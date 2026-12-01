/* ==========================================================================
   physics.js — Matter.js Engine, Hydrostatic Buoyancy, Stability & Dragging
   ========================================================================== */
(function (global) {
  'use strict';

  class PhysicsWorld {
    constructor(canvasW, canvasH, waterlineY, soundManager) {
      this.width = canvasW;
      this.height = canvasH;
      this.waterlineY = waterlineY;
      this.sound = soundManager;

      const { Engine, World, Bodies, Events } = global.Matter;
      this.Engine = Engine;
      this.World = World;
      this.Bodies = Bodies;
      this.Body = global.Matter.Body;
      this.Query = global.Matter.Query;

      this.engine = Engine.create({
        gravity: { x: 0, y: 1.0, scale: 0.001 },
        positionIterations: 10,
        velocityIterations: 8
      });

      this.dockBodies = [];
      this.ship = null;
      this.containers = [];
      this.ocean = null;
      this.difficulty = null;
      this.mission = null;

      this.dragged = null;
      this.dragOffset = { x: 0, y: 0 };
      this.preview = null;
      this.criticalTimer = 0; // tracks continuous time in critical capsize/danger state
      this.seaBoundsY = waterlineY + 38;

      this._buildDock();
      this._bindCollisionEvents();
    }

    _buildDock() {
      const { Bodies, World } = this;
      // Left port quay deck: x = 0..340, top at y = 500
      const dockSurface = Bodies.rectangle(170, 660, 340, 320, {
        isStatic: true,
        label: 'port_dock',
        friction: 0.9,
        restitution: 0.02,
        collisionFilter: { category: 0x0001 }
      });
      // Left boundary bollard wall so containers don't get pushed off left edge
      const leftWall = Bodies.rectangle(-15, 250, 30, 800, {
        isStatic: true,
        label: 'world_wall_left',
        collisionFilter: { category: 0x0001 }
      });
      const rightWall = Bodies.rectangle(this.width + 15, 250, 30, 800, {
        isStatic: true,
        label: 'world_wall_right',
        collisionFilter: { category: 0x0001 }
      });
      const ceilingWall = Bodies.rectangle(this.width / 2, -25, this.width, 50, {
        isStatic: true,
        label: 'world_ceiling',
        collisionFilter: { category: 0x0001 }
      });

      this.dockBodies = [dockSurface, leftWall, rightWall, ceilingWall];
      World.add(this.engine.world, this.dockBodies);
    }

    _bindCollisionEvents() {
      global.Matter.Events.on(this.engine, 'collisionStart', (event) => {
        if (!this.sound) return;
        for (const pair of event.pairs) {
          const { bodyA, bodyB } = pair;
          if (!bodyA.containerRef && !bodyB.containerRef) continue;
          if (this.dragged && (bodyA === this.dragged.body || bodyB === this.dragged.body)) continue;

          const relVx = bodyA.velocity.x - bodyB.velocity.x;
          const relVy = bodyA.velocity.y - bodyB.velocity.y;
          const speed = Math.hypot(relVx, relVy);
          if (speed > 1.35) {
            this.sound.playCollision(Math.min(1, (speed - 1.0) / 6.0));
          }
        }
      });
    }

    setupLevel(levelConfig, difficultyMod, oceanEnv, missionTracker) {
      const { World } = this;

      // Clear previous ship & containers
      if (this.ship) {
        World.remove(this.engine.world, this.ship.body);
      }
      for (const c of this.containers) {
        World.remove(this.engine.world, c.body);
      }

      this.containers = [];
      this.dragged = null;
      this.preview = null;
      this.criticalTimer = 0;

      this.ocean = oceanEnv;
      this.difficulty = difficultyMod;
      this.mission = missionTracker;

      const shipSpec = global.CargoGame.SHIP_CLASSES[levelConfig.shipClass];
      this.ship = new global.CargoGame.CargoShip(shipSpec, 900, this.waterlineY);
      World.add(this.engine.world, this.ship.body);

      // Arrange cargo containers neatly in staging rows on the port dock (x = 18..330, top at y = 500)
      this._spawnDockContainers(levelConfig.cargo, difficultyMod.massVariance);
    }

    _spawnDockContainers(cargoList, massVariance) {
      const { World } = this;
      const dockTopY = 500;
      // Organize into 3 accessible crane columns on the dock (Light/Med, Bulk/Ind, Heavy)
      // so players always have top-row access to different weight classes.
      const columns = [
        { x: 64, items: [] },
        { x: 168, items: [] },
        { x: 276, items: [] }
      ];

      cargoList.forEach((spec, idx) => {
        const c = new global.CargoGame.CargoContainer(idx + 1, spec, 0, 0, massVariance);
        const colIdx = c.mass >= 28 ? 2 : c.mass >= 18 ? 1 : 0;
        columns[colIdx].items.push(c);
      });

      // Rebalance column heights if any column has > 4 items
      for (let i = 0; i < columns.length; i++) {
        while (columns[i].items.length > 4) {
          const moved = columns[i].items.pop();
          const shortest = columns.reduce((a, b) => (a.items.length <= b.items.length ? a : b));
          shortest.items.push(moved);
        }
      }

      for (const col of columns) {
        let curBottomY = dockTopY;
        for (const c of col.items) {
          const cy = curBottomY - c.height / 2 - 0.5;
          this.Body.setPosition(c.body, { x: col.x, y: cy });
          curBottomY -= c.height + 0.5;
          this.containers.push(c);
          World.add(this.engine.world, c.body);
        }
      }
    }

    getLoadedContainers() {
      if (!this.ship) return [];
      const shipX = this.ship.body.position.x;
      const halfSpan = this.ship.hullWidth * 0.56;
      return this.containers.filter((c) => {
        if (c === this.dragged || c.state === 'fallen') return false;
        const pos = c.body.position;
        return (
          pos.x > shipX - halfSpan &&
          pos.x < shipX + halfSpan &&
          pos.y < this.waterlineY + 35 &&
          pos.x > 350
        );
      });
    }

    hasContainerOnTop(target) {
      const tb = target.body.bounds;
      for (const other of this.containers) {
        if (other === target || other === this.dragged || other.state === 'fallen') continue;
        const ob = other.body.bounds;
        const horizOverlap = Math.min(tb.max.x, ob.max.x) - Math.max(tb.min.x, ob.min.x);
        const verticalClose = Math.abs(ob.max.y - tb.min.y) < 12;
        if (horizOverlap > 14 && verticalClose) {
          return true;
        }
      }
      return false;
    }

    computeStabilityStats(extraSimulatedContainer = null) {
      if (!this.ship) {
        return {
          totalWeight: 0,
          leftWeight: 0,
          rightWeight: 0,
          comOffsetX: 0,
          stabilityPct: 100,
          tiltDeg: 0,
          zone: 'safe',
          shipX: 900,
          deckWidth: 400,
          maxTiltDeg: 22,
          balanceNorm: 0
        };
      }

      const loaded = this.getLoadedContainers();
      const items = loaded.map((c) => ({
        mass: c.mass,
        local: this.ship.worldToLocal(c.body.position.x, c.body.position.y)
      }));

      if (extraSimulatedContainer) {
        items.push({
          mass: extraSimulatedContainer.mass,
          local: this.ship.worldToLocal(extraSimulatedContainer.x, extraSimulatedContainer.y)
        });
      }

      const deckMid = (this.ship.localDeckLeftX + this.ship.localDeckRightX) / 2;
      let totalWeight = 0;
      let leftWeight = 0;
      let rightWeight = 0;
      let weightedOffsetSum = 0;
      let weightedHeightSum = 0;

      for (const item of items) {
        const relX = item.local.x - deckMid;
        const heightAboveDeck = Math.max(0, this.ship.localDeckTopY - item.local.y);
        totalWeight += item.mass;
        weightedOffsetSum += item.mass * relX;
        weightedHeightSum += item.mass * heightAboveDeck;

        if (relX < -8) leftWeight += item.mass;
        else if (relX > 8) rightWeight += item.mass;
        else {
          leftWeight += item.mass * 0.5;
          rightWeight += item.mass * 0.5;
        }
      }

      const comOffsetX = totalWeight > 0 ? weightedOffsetSum / totalWeight : 0;
      const avgHeight = totalWeight > 0 ? weightedHeightSum / totalWeight : 0;

      // Torque lever combines CoM offset and total load ratio
      const effectiveMaxTilt = Math.max(
        14,
        this.ship.maxTiltDeg + (this.difficulty ? this.difficulty.maxTiltBonus : 0)
      );
      const tiltDeg = this.ship.body.angle * (180 / Math.PI);
      const absTilt = Math.abs(tiltDeg);

      // Real stability formula based on tilt, CoM imbalance, stack height, and hull capacity
      const tiltPenalty = (absTilt / effectiveMaxTilt) * 82;
      const imbalNorm = totalWeight > 0
        ? Math.min(1.2, (Math.abs(weightedOffsetSum) / (this.ship.deckWidth * 0.45)) / Math.max(85, totalWeight * 0.85))
        : 0;
      const imbalPenalty = imbalNorm * 42;
      const heightPenalty = Math.max(0, (avgHeight - 55) / 140) * 14;
      const overloadPenalty = Math.max(0, (totalWeight - this.ship.maxCapacityTons) / 45) * 35;

      const stabilityPct = Math.max(0, Math.min(100, 100 - tiltPenalty - imbalPenalty - heightPenalty - overloadPenalty));

      let zone = 'safe';
      if (stabilityPct < 35 || absTilt > effectiveMaxTilt * 0.78) zone = 'danger';
      else if (stabilityPct < 70 || absTilt > effectiveMaxTilt * 0.45) zone = 'warning';

      const balanceNorm = Math.max(-1, Math.min(1, comOffsetX / (this.ship.deckWidth * 0.42)));

      return {
        totalWeight,
        leftWeight: Math.round(leftWeight),
        rightWeight: Math.round(rightWeight),
        comOffsetX,
        stabilityPct,
        tiltDeg,
        zone,
        shipX: this.ship.body.position.x,
        deckWidth: this.ship.deckWidth,
        maxTiltDeg: effectiveMaxTilt,
        balanceNorm
      };
    }

    startDrag(container, pointerX, pointerY) {
      if (!container || container.state === 'fallen') return { ok: false, reason: 'Unavailable' };

      if (container.state === 'loaded') {
        if (this.mission && !this.mission.level.allowRearrange) {
          return { ok: false, reason: 'Rearranging cargo is locked in this mission!' };
        }
      }
      if (this.hasContainerOnTop(container)) {
        return { ok: false, reason: 'Lift the upper container first!' };
      }

      if (this.mission && this.mission.level.maxMoves !== null) {
        if (this.mission.movesUsed >= this.mission.level.maxMoves) {
          return { ok: false, reason: 'No crane moves remaining!' };
        }
      }

      this.dragged = container;
      container.state = 'dragging';
      container.isSelected = true;

      this.dragOffset.x = container.body.position.x - pointerX;
      this.dragOffset.y = container.body.position.y - pointerY;

      this.Body.setStatic(container.body, true);
      this.Body.setVelocity(container.body, { x: 0, y: 0 });
      this.Body.setAngularVelocity(container.body, 0);
      this.Body.setAngle(container.body, 0);

      if (this.sound) this.sound.playSelect();
      return { ok: true };
    }

    moveDraggedTo(targetX, targetY) {
      if (!this.dragged) return;
      const body = this.dragged.body;

      // Clamp to playable canvas bounds
      const hw = this.dragged.width / 2;
      const hh = this.dragged.height / 2;
      const clampedX = Math.max(hw + 6, Math.min(this.width - hw - 6, targetX));
      const clampedY = Math.max(hh + 14, Math.min(this.waterlineY - hh - 4, targetY));

      // Solid obstacle list: dock, ship, and all other non-dragging containers
      const obstacles = [
        ...this.dockBodies,
        this.ship.body,
        ...this.containers
          .filter((c) => c !== this.dragged && c.state !== 'fallen')
          .map((c) => c.body)
      ];

      // Stepped collision-clamped motion prevents passing through containers, bridge, or dock
      const curX = body.position.x;
      const curY = body.position.y;
      const dx = clampedX - curX;
      const dy = clampedY - curY;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 8));

      let posX = curX;
      let posY = curY;

      for (let i = 0; i < steps; i++) {
        const stepX = dx / steps;
        const stepY = dy / steps;

        if (dy < 0) {
          // Lifting: clear vertical obstacles first
          this.Body.setPosition(body, { x: posX, y: posY + stepY });
          if (this.Query.collides(body, obstacles).length === 0) {
            posY += stepY;
          } else {
            this.Body.setPosition(body, { x: posX, y: posY });
          }

          this.Body.setPosition(body, { x: posX + stepX, y: posY });
          if (this.Query.collides(body, obstacles).length === 0) {
            posX += stepX;
          } else {
            this.Body.setPosition(body, { x: posX, y: posY });
          }
        } else {
          // Lowering: slide horizontally first
          this.Body.setPosition(body, { x: posX + stepX, y: posY });
          if (this.Query.collides(body, obstacles).length === 0) {
            posX += stepX;
          } else {
            this.Body.setPosition(body, { x: posX, y: posY });
          }

          this.Body.setPosition(body, { x: posX, y: posY + stepY });
          if (this.Query.collides(body, obstacles).length === 0) {
            posY += stepY;
          } else {
            this.Body.setPosition(body, { x: posX, y: posY });
          }
        }
      }

      // Slide completion pass along X if Y cleared an obstacle partway through
      const remX = clampedX - posX;
      if (Math.abs(remX) > 2) {
        const remSteps = Math.ceil(Math.abs(remX) / 8);
        const sx = remX / remSteps;
        for (let i = 0; i < remSteps; i++) {
          this.Body.setPosition(body, { x: posX + sx, y: posY });
          if (this.Query.collides(body, obstacles).length === 0) {
            posX += sx;
          } else {
            this.Body.setPosition(body, { x: posX, y: posY });
            break;
          }
        }
      }

      // Gently align dragged angle toward ship angle when over ship
      const overShip = posX > this.ship.body.position.x - this.ship.hullWidth / 2;
      this.Body.setAngle(body, overShip ? this.ship.body.angle * 0.5 : 0);

      this.preview = this.computePlacementPreview(this.dragged);
    }

    computePlacementPreview(container) {
      if (!container || !this.ship) return null;
      const pos = container.body.position;
      const local = this.ship.worldToLocal(pos.x, pos.y);

      const deckLeft = this.ship.localDeckLeftX;
      const deckRight = this.ship.localDeckRightX;
      const hw = container.width / 2;

      // Only show ship preview when hovering near/above ship span
      if (pos.x < 355) return null;

      // Check bridge overlap for center-bridge vessels
      const br = this.ship.localBridgeRect;
      const overlapsBridge =
        local.x + hw > br.x + 2 &&
        local.x - hw < br.x + br.w - 2;

      const withinDeckX = local.x - hw >= deckLeft - 8 && local.x + hw <= deckRight + 8;

      // Find highest support surface beneath the container in ship-local space
      let supportTopY = this.ship.localDeckTopY;
      let supportLeft = deckLeft;
      let supportRight = deckRight;
      let stackTier = 1;

      const loaded = this.getLoadedContainers();
      const belowContainers = [];

      for (const other of loaded) {
        if (other === container) continue;
        const ol = this.ship.worldToLocal(other.body.position.x, other.body.position.y);
        const ohw = other.width / 2;
        const ohh = other.height / 2;
        const overlapX = Math.min(local.x + hw, ol.x + ohw) - Math.max(local.x - hw, ol.x - ohw);
        // Must be below current container center and horizontally overlapping
        if (overlapX > 8 && ol.y > local.y - 6) {
          const topY = ol.y - ohh;
          if (topY < supportTopY) {
            supportTopY = topY;
          }
          belowContainers.push({ ol, ohw, topY });
        }
      }

      // Calculate how much of container bottom is supported at supportTopY
      let supportedSpan = 0;
      if (Math.abs(supportTopY - this.ship.localDeckTopY) < 4) {
        const clampedL = Math.max(local.x - hw, supportLeft);
        const clampedR = Math.min(local.x + hw, supportRight);
        supportedSpan = Math.max(0, clampedR - clampedL);
        stackTier = 1;
      } else {
        for (const bc of belowContainers) {
          if (Math.abs(bc.topY - supportTopY) < 10) {
            const cL = Math.max(local.x - hw, bc.ol.x - bc.ohw);
            const cR = Math.min(local.x + hw, bc.ol.x + bc.ohw);
            supportedSpan += Math.max(0, cR - cL);
          }
        }
        const heightAboveDeck = this.ship.localDeckTopY - supportTopY;
        stackTier = 1 + Math.round(heightAboveDeck / 42);
      }

      const supportRatio = supportedSpan / container.width;
      const targetLocalY = supportTopY - container.height / 2;
      const worldLanding = this.ship.localToWorld(local.x, targetLocalY);

      let status = 'valid';
      let reason = 'Good Placement';

      if (overlapsBridge) {
        status = 'invalid';
        reason = 'Blocked by Ship Bridge';
      } else if (!withinDeckX || supportRatio < 0.52) {
        status = 'invalid';
        reason = 'Unsupported / Overhang';
      } else if (stackTier > this.ship.maxStackHeight) {
        status = 'invalid';
        reason = `Max Stack (${this.ship.maxStackHeight} high)`;
      } else {
        // Simulate stability if dropped here
        const simStats = this.computeStabilityStats({
          mass: container.mass,
          x: worldLanding.x,
          y: worldLanding.y
        });

        // Mission 3 / 10 center heavy hint
        const deckMid = (deckLeft + deckRight) / 2;
        const offCenter = Math.abs(local.x - deckMid) > this.ship.deckWidth * 0.28;
        if (this.mission && this.mission.level.requireCenterHeavy && container.mass >= 28 && offCenter) {
          status = 'warning';
          reason = 'Heavy Cargo: Place in Center Zone';
        } else if (simStats.zone === 'danger') {
          status = 'warning';
          reason = `Heavy Tilt Risk (${Math.round(simStats.stabilityPct)}% Stab)`;
        } else if (simStats.zone === 'warning') {
          status = 'warning';
          reason = `Moderate Lean (${Math.round(simStats.stabilityPct)}% Stab)`;
        } else {
          status = 'valid';
          reason = `Balanced (${Math.round(simStats.stabilityPct)}% Stab)`;
        }
      }

      return {
        x: worldLanding.x,
        y: worldLanding.y,
        width: container.width,
        height: container.height,
        angle: this.ship.body.angle,
        status,
        reason
      };
    }

    releaseDrag() {
      if (!this.dragged) return;
      const container = this.dragged;
      const preview = this.preview;

      this.Body.setStatic(container.body, false);
      this.Body.setMass(container.body, container.physicsMass);
      this.Body.setVelocity(container.body, { x: 0, y: 1.2 });
      this.Body.setAngularVelocity(container.body, 0);

      // Update state based on where it was released
      const pos = container.body.position;
      if (pos.x > 350) {
        container.state = 'loaded';
        if (this.mission) {
          this.mission.registerMove();
          if (preview && preview.status === 'invalid') {
            this.mission.registerFailedPlacement();
          } else {
            const stats = this.computeStabilityStats();
            const deckMid = (this.ship.localDeckLeftX + this.ship.localDeckRightX) / 2;
            const local = this.ship.worldToLocal(pos.x, pos.y);
            const isCenter = Math.abs(local.x - deckMid) <= this.ship.deckWidth * 0.25;
            this.mission.registerContainerLoaded(container, stats, isCenter);
          }
        }
        if (this.sound) this.sound.playLoad();
      } else {
        container.state = 'dock';
        if (this.sound) this.sound.playClick();
      }

      this.dragged = null;
      this.preview = null;
    }

    step(dt) {
      if (!this.ship || !this.ocean) return { stats: this.computeStabilityStats(), shipFailed: null };

      const stats = this.computeStabilityStats();

      // Apply Hydrostatic Buoyancy & Wave Excitation to Ship
      if (!this.ship.sinking) {
        const body = this.ship.body;
        const pos = body.position;
        const vel = body.velocity;
        const waveY = this.ocean.getWaveHeight(pos.x);
        const waveSlope = this.ocean.getWaveSlope(pos.x);

        // Heave (vertical buoyancy + cargo draft sinking) — scaled for Matter.js delta^2 (~278)
        const cargoDraft = Math.min(34, stats.totalWeight * 0.088);
        const targetY = this.waterlineY + this.ship.baseDraft + cargoDraft + (waveY - this.waterlineY) * 0.62;
        const fy = ((targetY - pos.y) * 0.00018 - vel.y * 0.00095) * body.mass;

        // Horizontal mooring station-keeping
        const fx = ((this.ship.anchorX - pos.x) * 0.00009 - vel.x * 0.0008) * body.mass;

        this.Body.applyForce(body, pos, { x: fx, y: fy });

        // Restoring roll torque + wave excitation
        const waveTargetAngle = waveSlope * 0.65 * (this.difficulty ? this.difficulty.waveMultiplier : 1.0);
        const waveRockNoise =
          Math.sin(this.ocean.time * this.ocean.weather.waveSpeed * 1.45) *
          this.ocean.weather.rockTorque *
          (this.difficulty ? this.difficulty.waveMultiplier : 1.0) *
          0.045;

        // Cargo heeling torque from actual container masses & positions relative to center of buoyancy
        const heelingTorque = (stats.totalWeight * stats.comOffsetX) * 0.0000016;

        const restoringStiff =
          0.075 *
          this.ship.spec.restoringStiffness *
          (this.difficulty ? this.difficulty.stabilityTolerance : 1.0);

        const targetAngle = waveTargetAngle + waveRockNoise + heelingTorque / restoringStiff;
        const desiredAngVel =
          body.angularVelocity * 0.85 +
          (targetAngle - body.angle) * restoringStiff;

        this.Body.setAngularVelocity(body, desiredAngVel);

        // Check capsize / overload failure conditions
        const absTilt = Math.abs(stats.tiltDeg);
        if (absTilt >= stats.maxTiltDeg) {
          this.ship.triggerFailureAnimation('capsize', stats.tiltDeg);
          if (this.sound) this.sound.playSinking();
          return { stats, shipFailed: { mode: 'capsize', reason: `Ship capsized after tilting ${absTilt.toFixed(1)}°!` } };
        }

        if (stats.totalWeight > this.ship.maxCapacityTons + 45) {
          this.ship.triggerFailureAnimation('sink', stats.tiltDeg);
          if (this.sound) this.sound.playSinking();
          return { stats, shipFailed: { mode: 'sink', reason: 'Hull overloaded beyond safe displacement and sank!' } };
        }

        if (stats.stabilityPct <= 5) {
          this.criticalTimer += dt;
          if (this.criticalTimer >= 2.4) {
            this.ship.triggerFailureAnimation('capsize', stats.tiltDeg || 1);
            if (this.sound) this.sound.playSinking();
            return { stats, shipFailed: { mode: 'capsize', reason: 'Critical stability failure was not corrected in time!' } };
          }
        } else {
          this.criticalTimer = Math.max(0, this.criticalTimer - dt * 1.5);
        }
      } else {
        // Sinking / Capsizing cinematic animation driven by Matter.js
        this.ship.sinkProgress += dt;
        const body = this.ship.body;
        const sinkForceY = 0.00055 * body.mass;
        this.Body.applyForce(body, body.position, { x: 0, y: sinkForceY });
        if (this.ship.sinkingMode === 'capsize') {
          this.Body.setAngularVelocity(body, this.ship.capsizeDir * 0.018);
        }
      }

      // Advance Matter.js fixed physics step (16.667 ms)
      this.Engine.update(this.engine, 1000 / 60);

      // Update container states & detect overboard splashes
      for (const c of this.containers) {
        if (c === this.dragged || c.state === 'fallen') continue;
        const p = c.body.position;

        // Check if container fell into the ocean (between dock and ship, or off the ship's far side)
        const inSeaZone = p.y > this.seaBoundsY && p.x > 342;
        const offShipHull =
          p.x < this.ship.body.position.x - this.ship.hullWidth * 0.56 ||
          p.x > this.ship.body.position.x + this.ship.hullWidth * 0.56 ||
          p.y > this.waterlineY + 55;

        if (inSeaZone && offShipHull) {
          c.state = 'fallen';
          this.Body.setVelocity(c.body, { x: c.body.velocity.x * 0.25, y: 1.5 });
          c.body.frictionAir = 0.14;
          if (this.ocean) this.ocean.spawnSplash(p.x, this.waterlineY, 1.3);
          if (this.sound) this.sound.playSplash();
          if (this.mission && !this.ship.sinking) {
            this.mission.registerDropOverboard(c);
          }
        } else if (p.x > 350 && p.y < this.waterlineY + 35) {
          c.state = 'loaded';
        }
      }

      return { stats, shipFailed: null };
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.PhysicsWorld = PhysicsWorld;
})(window);
