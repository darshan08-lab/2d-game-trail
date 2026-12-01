/* ==========================================================================
   ship.js — Detailed Cargo Ship Physics Body, Ocean Environment & Renderer
   ========================================================================== */
(function (global) {
  'use strict';

  class OceanEnvironment {
    constructor(canvasW, canvasH, waterlineY) {
      this.width = canvasW;
      this.height = canvasH;
      this.waterlineY = waterlineY;
      this.time = 0;

      this.weather = global.CargoGame.WEATHER_PRESETS.calm;
      this.waveMultiplier = 1.0;

      // Ambient clouds
      this.clouds = Array.from({ length: 7 }, (_, i) => ({
        x: i * 240 + Math.random() * 80,
        y: 55 + (i % 3) * 48 + Math.random() * 20,
        scale: 0.75 + Math.random() * 0.65,
        speed: 8 + Math.random() * 10
      }));

      // Distant seagulls
      this.birds = Array.from({ length: 5 }, (_, i) => ({
        x: 320 + i * 210,
        y: 120 + (i % 2) * 45,
        phase: Math.random() * Math.PI * 2,
        speed: 18 + Math.random() * 14
      }));

      // Rain drops & splashes
      this.rain = Array.from({ length: 120 }, () => ({
        x: Math.random() * canvasW,
        y: Math.random() * waterlineY,
        len: 12 + Math.random() * 14,
        speed: 520 + Math.random() * 220
      }));
      this.splashes = [];
      this.smokePuffs = [];
      this.lightningAlpha = 0;
      this.lightningTimer = 4;
    }

    setWeather(weatherPreset, waveMultiplier = 1.0) {
      this.weather = weatherPreset;
      this.waveMultiplier = waveMultiplier;
    }

    getWaveAmplitude() {
      return this.weather.waveAmp * this.waveMultiplier;
    }

    getWaveHeight(x, t = this.time) {
      const amp = this.getWaveAmplitude();
      const f = this.weather.waveFreq;
      const spd = this.weather.waveSpeed;
      const primary = Math.sin(x * f + t * spd) * amp;
      const secondary = Math.sin(x * f * 1.9 - t * spd * 1.35) * (amp * 0.35);
      return this.waterlineY + primary + secondary;
    }

    getWaveSlope(x, t = this.time) {
      const dx = 24;
      const y1 = this.getWaveHeight(x - dx, t);
      const y2 = this.getWaveHeight(x + dx, t);
      return Math.atan2(y2 - y1, dx * 2);
    }

    spawnSplash(x, y, intensity = 1.0) {
      const count = Math.round(14 * intensity);
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.15 + Math.random() * 0.7);
        const speed = (110 + Math.random() * 210) * Math.sqrt(intensity);
        this.splashes.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3 + Math.random() * 5,
          life: 0.7 + Math.random() * 0.45,
          maxLife: 1.0
        });
      }
    }

    spawnSmoke(x, y) {
      if (this.smokePuffs.length > 28) return;
      this.smokePuffs.push({
        x,
        y,
        vx: -18 - Math.random() * 14,
        vy: -26 - Math.random() * 15,
        radius: 6 + Math.random() * 5,
        alpha: 0.45
      });
    }

    update(dt, gfxQuality = 'high') {
      this.time += dt;

      for (const c of this.clouds) {
        c.x += c.speed * (this.weather.id === 'storm' ? 2.2 : 1.0) * dt;
        if (c.x - 120 > this.width) c.x = -140;
      }

      for (const b of this.birds) {
        b.x += b.speed * dt;
        b.phase += dt * 6;
        if (b.x > this.width + 40) b.x = -40;
      }

      if (this.weather.rainCount > 0 && gfxQuality !== 'low') {
        const activeRain = gfxQuality === 'medium'
          ? Math.floor(this.weather.rainCount * 0.5)
          : this.weather.rainCount;
        for (let i = 0; i < activeRain; i++) {
          const r = this.rain[i];
          r.x -= 130 * dt;
          r.y += r.speed * dt;
          if (r.y > this.waterlineY + 20) {
            r.y = -20;
            r.x = Math.random() * (this.width + 160);
          }
        }
      }

      if (this.weather.id === 'storm') {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightningAlpha = 0.45;
          this.lightningTimer = 4.5 + Math.random() * 6.5;
        }
        this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 1.8);
      } else {
        this.lightningAlpha = 0;
      }

      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const s = this.splashes[i];
        s.vy += 580 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) this.splashes.splice(i, 1);
      }

      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const p = this.smokePuffs[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.radius += 11 * dt;
        p.alpha -= 0.22 * dt;
        if (p.alpha <= 0) this.smokePuffs.splice(i, 1);
      }
    }

    drawBackdrop(ctx, gfxQuality = 'high') {
      const w = this.width;
      const wl = this.waterlineY;
      const wp = this.weather;

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, wl + 40);
      skyGrad.addColorStop(0, wp.skyTop);
      skyGrad.addColorStop(1, wp.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, wl + 50);

      // Sun & atmospheric glow (in calm / medium weather)
      if (wp.id === 'calm' || wp.id === 'medium') {
        const sunX = 1180;
        const sunY = 125;
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 190);
        sunGlow.addColorStop(0, wp.id === 'calm' ? 'rgba(255, 244, 195, 0.95)' : 'rgba(255, 236, 180, 0.55)');
        sunGlow.addColorStop(0.35, 'rgba(255, 214, 120, 0.22)');
        sunGlow.addColorStop(1, 'rgba(255, 214, 120, 0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 190, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Storm lightning flash
      if (this.lightningAlpha > 0) {
        ctx.fillStyle = `rgba(215, 235, 255, ${this.lightningAlpha})`;
        ctx.fillRect(0, 0, w, wl + 40);
      }

      // Moving clouds
      ctx.fillStyle = wp.cloudTint;
      for (const c of this.clouds) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.arc(26, -8, 32, 0, Math.PI * 2);
        ctx.arc(58, -2, 24, 0, Math.PI * 2);
        ctx.arc(-24, 4, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Distant harbor skyline & port cranes
      this.drawHarborScenery(ctx);

      // Birds (only in calm/medium)
      if (wp.id === 'calm' || wp.id === 'medium') {
        ctx.strokeStyle = 'rgba(15, 40, 72, 0.55)';
        ctx.lineWidth = 1.8;
        for (const b of this.birds) {
          const wing = Math.sin(b.phase) * 5;
          ctx.beginPath();
          ctx.moveTo(b.x - 8, b.y + wing);
          ctx.quadraticCurveTo(b.x - 3, b.y - 4, b.x, b.y);
          ctx.quadraticCurveTo(b.x + 3, b.y - 4, b.x + 8, b.y + wing);
          ctx.stroke();
        }
      }

      // Back ocean layer (behind ship)
      this.drawWaveLayer(ctx, wp.waterTop, wp.waterDeep, 0.9, 1.0, 0);

      // Smoke puffs rising behind/above ship funnel
      for (const p of this.smokePuffs) {
        ctx.fillStyle = `rgba(220, 230, 242, ${Math.max(0, p.alpha)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawHarborScenery(ctx) {
      const baseY = this.waterlineY + 12;
      ctx.save();

      // Distant coastal hills
      ctx.fillStyle = 'rgba(13, 44, 78, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.quadraticCurveTo(240, baseY - 78, 520, baseY - 22);
      ctx.quadraticCurveTo(790, baseY - 64, 1080, baseY - 18);
      ctx.quadraticCurveTo(1280, baseY - 45, 1440, baseY);
      ctx.lineTo(1440, baseY);
      ctx.closePath();
      ctx.fill();

      // Distant port buildings & warehouses
      ctx.fillStyle = 'rgba(12, 38, 68, 0.45)';
      const blocks = [
        [38, 66, 45], [112, 84, 58], [210, 52, 38],
        [1240, 74, 48], [1325, 92, 68]
      ];
      for (const [bx, bw, bh] of blocks) {
        ctx.fillRect(bx, baseY - bh, bw, bh);
      }

      // Distant lighthouse on far right breakwater
      const lx = 1365;
      ctx.fillStyle = 'rgba(235, 244, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(lx - 11, baseY);
      ctx.lineTo(lx - 6, baseY - 82);
      ctx.lineTo(lx + 6, baseY - 82);
      ctx.lineTo(lx + 11, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(214, 40, 40, 0.55)';
      ctx.fillRect(lx - 8, baseY - 56, 16, 14);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(lx, baseY - 86, 5, 0, Math.PI * 2);
      ctx.fill();

      // Distant port gantry cranes silhouette
      ctx.strokeStyle = 'rgba(18, 48, 82, 0.5)';
      ctx.lineWidth = 3;
      for (const cx of [145, 275]) {
        ctx.beginPath();
        ctx.moveTo(cx, baseY);
        ctx.lineTo(cx + 8, baseY - 135);
        ctx.lineTo(cx + 26, baseY - 135);
        ctx.lineTo(cx + 34, baseY);
        ctx.moveTo(cx - 26, baseY - 115);
        ctx.lineTo(cx + 76, baseY - 122);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawWaveLayer(ctx, topColor, deepColor, alpha, ampScale, phaseOffset) {
      const w = this.width;
      const h = this.height;
      const step = 18;
      const t = this.time + phaseOffset;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += step) {
        const y = this.waterlineY + (this.getWaveHeight(x, t) - this.waterlineY) * ampScale;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, this.waterlineY - 20, 0, h);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, deepColor);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle crest foam line
      ctx.strokeStyle = 'rgba(224, 247, 255, 0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        const y = this.waterlineY + (this.getWaveHeight(x, t) - this.waterlineY) * ampScale;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawForeground(ctx, gfxQuality = 'high') {
      // Foreground translucent wave layer (partially covers ship keel)
      this.drawWaveLayer(ctx, '#1b85cc', '#05294a', 0.56, 1.12, 1.8);

      // Specular sun shimmer on water (high quality)
      if (gfxQuality === 'high' && (this.weather.id === 'calm' || this.weather.id === 'medium')) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 240, 190, 0.16)';
        for (let i = 0; i < 9; i++) {
          const sy = this.waterlineY + 26 + i * 24;
          const sw = 120 - i * 8 + Math.sin(this.time * 2 + i) * 18;
          const sx = 1170 + Math.sin(this.time * 1.4 + i * 0.9) * 16 - sw / 2;
          ctx.beginPath();
          ctx.roundRect(sx, sy, sw, 4, 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Splash droplets
      for (const s of this.splashes) {
        ctx.fillStyle = `rgba(220, 246, 255, ${Math.min(1, s.life * 1.3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rain streaks
      if (this.weather.rainCount > 0 && gfxQuality !== 'low') {
        const activeRain = gfxQuality === 'medium'
          ? Math.floor(this.weather.rainCount * 0.5)
          : this.weather.rainCount;
        ctx.strokeStyle = 'rgba(205, 232, 255, 0.38)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i < activeRain; i++) {
          const r = this.rain[i];
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - 5, r.y + r.len);
        }
        ctx.stroke();
      }
    }
  }

  class CargoShip {
    constructor(shipSpec, anchorX, waterlineY) {
      this.spec = shipSpec;
      this.anchorX = anchorX;
      this.waterlineY = waterlineY;

      this.hullWidth = shipSpec.hullWidth;
      this.hullHeight = shipSpec.hullHeight;
      this.deckWidth = shipSpec.deckWidth;
      this.maxTiltDeg = shipSpec.maxTiltDeg;
      this.maxCapacityTons = shipSpec.maxCapacityTons;
      this.maxStackHeight = shipSpec.maxStackHeight;

      this.baseDraft = 16;
      this.sinking = false;
      this.sinkingMode = null; // 'capsize' | 'sink'
      this.capsizeDir = 1;
      this.sinkProgress = 0;
      this.smokeTimer = 0;

      // Build Matter.js compound body around origin (0,0) then align local coordinates
      const { Bodies, Body } = global.Matter;
      const parts = [];

      // 1. Heavy ballast keel + lower hull (deck top sits at local Y = -10 before CoM shift)
      const deckLocalTop = -10;
      const hullThick = this.hullHeight;
      const keel = Bodies.rectangle(0, deckLocalTop + hullThick / 2, this.hullWidth, hullThick, {
        label: 'ship_hull',
        friction: 0.92,
        frictionStatic: 1.3,
        restitution: 0.02,
        density: 0.008
      });
      parts.push(keel);

      // 2. Left & right deck edge coaming stops (keeps cargo inside deck lips at mild tilts)
      const stopH = 14;
      const stopW = 12;
      const deckLeftEdge = -this.deckWidth / 2;
      const deckRightEdge = this.deckWidth / 2;

      const leftStop = Bodies.rectangle(
        deckLeftEdge - stopW / 2,
        deckLocalTop - stopH / 2,
        stopW,
        stopH,
        { label: 'ship_bow_stop', friction: 0.6, restitution: 0.05, density: 0.002 }
      );
      parts.push(leftStop);

      // 3. Bridge superstructure collider (either stern-right or center)
      const bw = shipSpec.bridgeWidth;
      const bh = shipSpec.bridgeHeight;
      let bridgeLocalX;
      if (shipSpec.bridgeLayout === 'center') {
        bridgeLocalX = 0;
        // Also add stern coaming stop on far right
        parts.push(Bodies.rectangle(
          deckRightEdge + stopW / 2,
          deckLocalTop - stopH / 2,
          stopW,
          stopH,
          { label: 'ship_stern_stop', friction: 0.6, restitution: 0.05, density: 0.002 }
        ));
      } else {
        bridgeLocalX = deckRightEdge + bw / 2 + 4;
      }

      const bridgeBody = Bodies.rectangle(
        bridgeLocalX,
        deckLocalTop - bh / 2,
        bw,
        bh,
        { label: 'ship_bridge', friction: 0.5, restitution: 0.05, density: 0.002 }
      );
      parts.push(bridgeBody);

      this.body = Body.create({
        parts,
        frictionAir: 0.06,
        restitution: 0.02
      });

      // Calibrate mass & inertia so cargo weight creates tangible, controlled tilting
      Body.setMass(this.body, 145);
      Body.setInertia(this.body, 420000);

      // Record exact offset between raw local origin (0,0) and Matter.js CoM
      this.comOffsetX = this.body.position.x;
      this.comOffsetY = this.body.position.y;

      // Local coordinates relative to this.body.position
      this.localDeckTopY = deckLocalTop - this.comOffsetY;
      this.localDeckLeftX = deckLeftEdge - this.comOffsetX;
      this.localDeckRightX = deckRightEdge - this.comOffsetX;
      this.localBridgeRect = {
        x: bridgeLocalX - bw / 2 - this.comOffsetX,
        y: deckLocalTop - bh - this.comOffsetY,
        w: bw,
        h: bh
      };
      this.localHullCenterX = -this.comOffsetX;

      // Move body into initial harbor position
      Body.setPosition(this.body, {
        x: this.anchorX,
        y: this.waterlineY + this.baseDraft
      });
    }

    getDeckWorldCenter() {
      const cos = Math.cos(this.body.angle);
      const sin = Math.sin(this.body.angle);
      const lx = (this.localDeckLeftX + this.localDeckRightX) / 2;
      const ly = this.localDeckTopY;
      return {
        x: this.body.position.x + lx * cos - ly * sin,
        y: this.body.position.y + lx * sin + ly * cos
      };
    }

    worldToLocal(wx, wy) {
      const dx = wx - this.body.position.x;
      const dy = wy - this.body.position.y;
      const cos = Math.cos(-this.body.angle);
      const sin = Math.sin(-this.body.angle);
      return {
        x: dx * cos - dy * sin,
        y: dx * sin + dy * cos
      };
    }

    localToWorld(lx, ly) {
      const cos = Math.cos(this.body.angle);
      const sin = Math.sin(this.body.angle);
      return {
        x: this.body.position.x + lx * cos - ly * sin,
        y: this.body.position.y + lx * sin + ly * cos
      };
    }

    triggerFailureAnimation(mode, tiltDir = 1) {
      if (this.sinking) return;
      this.sinking = true;
      this.sinkingMode = mode; // 'capsize' or 'sink'
      this.capsizeDir = tiltDir >= 0 ? 1 : -1;
      this.sinkProgress = 0;
    }

    draw(ctx, ocean, requireCenterHeavy = false) {
      const pos = this.body.position;
      const angle = this.body.angle;

      // Funnel world position for smoke puffs
      if (!this.sinking) {
        this.smokeTimer += 0.016;
        if (this.smokeTimer > 0.45 && ocean) {
          this.smokeTimer = 0;
          const fx = this.localBridgeRect.x + this.localBridgeRect.w * 0.65;
          const fy = this.localBridgeRect.y - 26;
          const wp = this.localToWorld(fx, fy);
          ocean.spawnSmoke(wp.x, wp.y);
        }
      }

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(angle);

      const hw = this.hullWidth / 2;
      const deckY = this.localDeckTopY;
      const cx = this.localHullCenterX;
      const keelBottom = deckY + this.hullHeight;

      // 1. Ship Hull Silhouette (tapered bow on left, shapely stern on right)
      ctx.beginPath();
      ctx.moveTo(cx - hw - 26, deckY - 6); // bow flare
      ctx.lineTo(cx + hw + 10, deckY - 2); // stern deck
      ctx.lineTo(cx + hw, keelBottom - 10);
      ctx.quadraticCurveTo(cx + hw - 18, keelBottom, cx + hw - 44, keelBottom);
      ctx.lineTo(cx - hw + 54, keelBottom);
      ctx.quadraticCurveTo(cx - hw + 6, keelBottom, cx - hw - 26, deckY - 6);
      ctx.closePath();

      const hullGrad = ctx.createLinearGradient(0, deckY, 0, keelBottom);
      hullGrad.addColorStop(0, this.spec.hullColor);
      hullGrad.addColorStop(0.55, this.spec.hullColor);
      hullGrad.addColorStop(0.56, '#1b263b');
      hullGrad.addColorStop(1, '#0d1b2a');
      ctx.fillStyle = hullGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hull accent stripe & Plimsoll waterline mark
      ctx.fillStyle = this.spec.hullStripe;
      ctx.fillRect(cx - hw + 10, deckY + 12, this.hullWidth - 16, 6);

      // Anchor emblem near bow
      ctx.fillStyle = '#e2edf8';
      ctx.beginPath();
      ctx.arc(cx - hw + 24, deckY + 28, 5, 0, Math.PI * 2);
      ctx.fill();

      // Portholes along hull
      ctx.fillStyle = '#90e0ef';
      for (let px = cx - hw + 60; px < cx + hw - 30; px += 46) {
        ctx.beginPath();
        ctx.arc(px, deckY + 28, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ship name painted on hull
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(this.spec.name.toUpperCase(), cx - hw + 54, deckY + 46);

      // 2. Cargo Deck Steel Surface & Bay Markings
      ctx.fillStyle = '#2b3a4a';
      ctx.fillRect(this.localDeckLeftX - 12, deckY - 2, this.deckWidth + 24, 12);

      // Cargo bay stripes
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(this.localDeckLeftX - 12, deckY - 14, 12, 14);
      if (this.spec.bridgeLayout === 'center') {
        ctx.fillRect(this.localDeckRightX, deckY - 14, 12, 14);
      }

      // Center balance guide marker on deck
      const deckMid = (this.localDeckLeftX + this.localDeckRightX) / 2;
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(deckMid, deckY - 2);
      ctx.lineTo(deckMid, deckY + 10);
      ctx.stroke();

      // If Level requires Heavy Cargo in Center Zone, highlight center zone cleanly
      if (requireCenterHeavy) {
        const zoneW = this.deckWidth * 0.56;
        ctx.fillStyle = 'rgba(255, 183, 3, 0.2)';
        ctx.fillRect(deckMid - zoneW / 2, deckY - 5, zoneW, 5);
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HEAVY ZONE', deckMid, deckY + 9);
      }

      // 3. Bridge & Superstructure
      const br = this.localBridgeRect;
      // Funnel / Smokestack behind bridge
      ctx.fillStyle = '#fb8500';
      ctx.fillRect(br.x + br.w * 0.45, br.y - 26, 18, 28);
      ctx.fillStyle = '#0b192c';
      ctx.fillRect(br.x + br.w * 0.45, br.y - 26, 18, 8);

      // Main bridge tower
      ctx.fillStyle = '#eef4fa';
      ctx.beginPath();
      ctx.roundRect(br.x, br.y, br.w, br.h, [4, 4, 0, 0]);
      ctx.fill();
      ctx.strokeStyle = '#1b3a5c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Bridge overhanging wheelhouse wing
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(br.x - 6, br.y + 12, br.w + 12, 18);
      ctx.strokeRect(br.x - 6, br.y + 12, br.w + 12, 18);

      // Wheelhouse windows
      ctx.fillStyle = '#1b4965';
      ctx.fillRect(br.x - 2, br.y + 16, br.w + 4, 9);

      // Cabin windows on lower decks
      ctx.fillStyle = '#48cae4';
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillRect(br.x + 10 + col * 18, br.y + 42 + row * 22, 10, 9);
        }
      }

      // Radar mast
      const mastX = br.x + br.w * 0.5;
      ctx.strokeStyle = '#cbd8e6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mastX, br.y);
      ctx.lineTo(mastX, br.y - 24);
      ctx.moveTo(mastX - 11, br.y - 16);
      ctx.lineTo(mastX + 11, br.y - 16);
      ctx.stroke();

      // Navigation masthead light
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(mastX, br.y - 25, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.OceanEnvironment = OceanEnvironment;
  global.CargoGame.CargoShip = CargoShip;
})(window);
