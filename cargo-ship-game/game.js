/* ==========================================================================
   game.js — Main Loop, Canvas Rendering, Crane Input & State Orchestrator
   ========================================================================== */
(function (global) {
  'use strict';

  const LOGICAL_W = 1440;
  const LOGICAL_H = 810;
  const WATERLINE_Y = 540;

  class CargoShipGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.state = 'loading'; // loading | menu | playing | paused | sinking | complete | gameover
      this.currentLevelId = 1;
      this.currentLevel = null;
      this.mission = null;

      this.sound = new global.CargoGame.SoundManager();
      this.ocean = new global.CargoGame.OceanEnvironment(LOGICAL_W, LOGICAL_H, WATERLINE_Y);
      this.physics = new global.CargoGame.PhysicsWorld(LOGICAL_W, LOGICAL_H, WATERLINE_Y, this.sound);

      this.ui = new global.CargoGame.UIManager({
        onClickSfx: () => this.sound.playClick(),
        onStartLevel: (id) => this.startLevel(id),
        onRestartLevel: () => this.startLevel(this.currentLevelId),
        onNextLevel: () => this.startLevel(Math.min(global.CargoGame.LEVELS.length, this.currentLevelId + 1)),
        onPauseToggle: () => this.togglePause(),
        onResume: () => this.resumeGame(),
        onReturnToMenu: () => this.enterMainMenu(),
        onSettingsChanged: (s) => this.applySettings(s)
      });

      this.selectedContainer = null;
      this.hoveredContainer = null;
      this.pointer = { x: 450, y: 240, down: false };
      this.keysDown = new Set();
      this.cranePos = { x: 240, y: 180 };
      this.sinkingTimer = 0;
      this.pendingFailureReason = '';

      this.accumulator = 0;
      this.lastFrameTime = 0;

      this._setupInput();
      this._handleResize();
      global.addEventListener('resize', () => this._handleResize());

      this.applySettings(this.ui.saveData.settings);
      this._runBootSequence();
    }

    _runBootSequence() {
      let pct = 15;
      this.ui.setLoadingProgress(pct, 'Loading Matter.js rigid-body physics...');
      const steps = [
        { p: 45, msg: 'Calibrating ocean wave and buoyancy solvers...' },
        { p: 75, msg: 'Preparing cargo fleet and port crane systems...' },
        { p: 100, msg: 'Ready to set sail!' }
      ];

      let idx = 0;
      const timer = setInterval(() => {
        if (idx < steps.length) {
          this.ui.setLoadingProgress(steps[idx].p, steps[idx].msg);
          idx++;
        } else {
          clearInterval(timer);
          this.enterMainMenu();
          this.lastFrameTime = performance.now();
          requestAnimationFrame((ts) => this._loop(ts));
        }
      }, 220);
    }

    applySettings(settings) {
      this.sound.setSettings({
        soundEnabled: settings.soundEnabled,
        musicVolume: settings.musicVolume,
        sfxVolume: settings.sfxVolume
      });
    }

    _handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = LOGICAL_W * dpr;
      this.canvas.height = LOGICAL_H * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      // Account for object-fit: contain letterboxing
      const aspectCanvas = LOGICAL_W / LOGICAL_H;
      const aspectRect = rect.width / rect.height;
      let renderW = rect.width;
      let renderH = rect.height;
      let offsetX = 0;
      let offsetY = 0;

      if (aspectRect > aspectCanvas) {
        renderW = rect.height * aspectCanvas;
        offsetX = (rect.width - renderW) / 2;
      } else {
        renderH = rect.width / aspectCanvas;
        offsetY = (rect.height - renderH) / 2;
      }

      const x = ((clientX - rect.left - offsetX) / renderW) * LOGICAL_W;
      const y = ((clientY - rect.top - offsetY) / renderH) * LOGICAL_H;
      return {
        x: Math.max(0, Math.min(LOGICAL_W, x)),
        y: Math.max(0, Math.min(LOGICAL_H, y))
      };
    }

    _setupInput() {
      // Unlock Web Audio on first user interaction anywhere
      const unlockOnce = () => {
        this.sound.unlock();
        if (this.state === 'menu') this.sound.startMenuMusic();
      };
      window.addEventListener('pointerdown', unlockOnce, { once: true });
      window.addEventListener('keydown', unlockOnce, { once: true });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        const pt = this._toCanvasCoords(e.clientX, e.clientY);
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;
        this.pointer.down = true;

        const hit = this._findContainerAt(pt.x, pt.y);
        if (hit) {
          this._selectContainer(hit);
          const res = this.physics.startDrag(hit, pt.x, pt.y);
          if (!res.ok) {
            this.ui.showToast(res.reason);
          } else {
            this.canvas.classList.add('dragging');
          }
        } else {
          this._selectContainer(null);
        }
      });

      window.addEventListener('pointermove', (e) => {
        const pt = this._toCanvasCoords(e.clientX, e.clientY);
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;

        if (this.state !== 'playing') return;

        if (this.physics.dragged) {
          this.physics.moveDraggedTo(
            pt.x + this.physics.dragOffset.x,
            pt.y + this.physics.dragOffset.y
          );
          this.cranePos.x = this.physics.dragged.body.position.x;
          this.cranePos.y = this.physics.dragged.body.position.y - this.physics.dragged.height / 2;
        } else {
          const hit = this._findContainerAt(pt.x, pt.y);
          if (this.hoveredContainer && this.hoveredContainer !== hit) {
            this.hoveredContainer.isHovered = false;
          }
          this.hoveredContainer = hit;
          if (hit) hit.isHovered = true;
        }
      });

      window.addEventListener('pointerup', () => {
        this.pointer.down = false;
        this.canvas.classList.remove('dragging');
        if (this.state === 'playing' && this.physics.dragged) {
          this.physics.releaseDrag();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
          return;
        }

        if (e.key === 'm' || e.key === 'M') {
          this.ui.toggleSound();
          return;
        }

        if (this.state !== 'playing') return;

        if (e.key === 'r' || e.key === 'R') {
          this.startLevel(this.currentLevelId);
          return;
        }

        if (e.key === 'Tab' || e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          const dir = e.key === 'q' || e.key === 'Q' || e.shiftKey ? -1 : 1;
          this._cycleSelection(dir);
          return;
        }

        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (this.physics.dragged) {
            this.physics.releaseDrag();
          } else if (this.selectedContainer) {
            const p = this.selectedContainer.body.position;
            const res = this.physics.startDrag(this.selectedContainer, p.x, p.y);
            if (!res.ok) this.ui.showToast(res.reason);
          } else {
            this._cycleSelection(1);
          }
          return;
        }

        this.keysDown.add(e.key.toLowerCase());
      });

      window.addEventListener('keyup', (e) => {
        this.keysDown.delete(e.key.toLowerCase());
      });
    }

    _findContainerAt(x, y) {
      // Check top-most first (reverse draw order)
      for (let i = this.physics.containers.length - 1; i >= 0; i--) {
        const c = this.physics.containers[i];
        if (c.state === 'fallen') continue;
        const pos = c.body.position;
        const hw = c.width / 2 + 4;
        const hh = c.height / 2 + 4;
        if (Math.abs(x - pos.x) <= hw && Math.abs(y - pos.y) <= hh) {
          return c;
        }
      }
      return null;
    }

    _selectContainer(container) {
      if (this.selectedContainer) this.selectedContainer.isSelected = false;
      this.selectedContainer = container;
      if (container) container.isSelected = true;
    }

    _cycleSelection(dir) {
      const available = this.physics.containers.filter((c) => c.state !== 'fallen');
      if (available.length === 0) return;
      const curIdx = available.indexOf(this.selectedContainer);
      const nextIdx = (curIdx + dir + available.length) % available.length;
      this._selectContainer(available[nextIdx]);
      this.sound.playSelect();
    }

    enterMainMenu() {
      this.state = 'menu';
      this.ui.hideAllModals();
      this.ui.showScreen('menu');
      this.ui.refreshMenuStats();

      // Showcase ship on menu backdrop
      const showcaseLevel = global.CargoGame.LEVELS[1];
      const diff = global.CargoGame.DIFFICULTY_MODIFIERS.medium;
      this.ocean.setWeather(global.CargoGame.WEATHER_PRESETS.calm, 0.75);
      this.physics.setupLevel(showcaseLevel, diff, this.ocean, null);
      // Place 4 showcase containers nicely balanced on deck for menu visual
      const shipX = this.physics.ship.body.position.x;
      const offsets = [-115, -25, 65, 145];
      offsets.forEach((ox, i) => {
        const c = this.physics.containers[i];
        if (c) {
          global.Matter.Body.setPosition(c.body, { x: shipX + ox, y: 470 });
          c.state = 'loaded';
        }
      });

      this.sound.setOceanIntensity(0.25);
      if (this.sound.unlocked) this.sound.startMenuMusic();
    }

    startLevel(levelId) {
      const levelConfig = global.CargoGame.LEVELS.find((l) => l.id === levelId) || global.CargoGame.LEVELS[0];
      const diffKey = this.ui.saveData.settings.difficulty;
      const diffMod = global.CargoGame.DIFFICULTY_MODIFIERS[diffKey] || global.CargoGame.DIFFICULTY_MODIFIERS.medium;
      const weatherPreset = global.CargoGame.WEATHER_PRESETS[levelConfig.weather];

      this.currentLevelId = levelConfig.id;
      this.currentLevel = levelConfig;
      this.mission = new global.CargoGame.MissionTracker(levelConfig, diffMod);

      this.ocean.setWeather(weatherPreset, diffMod.waveMultiplier);
      this.physics.setupLevel(levelConfig, diffMod, this.ocean, this.mission);

      this.selectedContainer = null;
      this.hoveredContainer = null;
      this.sinkingTimer = 0;
      this.pendingFailureReason = '';
      this.state = 'playing';

      this.sound.stopMenuMusic();
      const waveInt = weatherPreset.id === 'calm' ? 0.25 : weatherPreset.id === 'medium' ? 0.5 : weatherPreset.id === 'strong' ? 0.78 : 1.0;
      this.sound.setOceanIntensity(waveInt);

      this.ui.hideAllModals();
      this.ui.showScreen(null);
      this.ui.showToast(`Level ${levelConfig.id}: ${levelConfig.name}`);
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      if (this.physics.dragged) this.physics.releaseDrag();
      this.ui.showPause(this.currentLevel);
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.ui.hideAllModals();
      this.state = 'playing';
      this.lastFrameTime = performance.now();
    }

    togglePause() {
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    }

    _handleKeyboardCrane(dt) {
      if (!this.physics.dragged) return;
      let vx = 0;
      let vy = 0;
      const speed = 420;
      if (this.keysDown.has('arrowleft') || this.keysDown.has('a')) vx -= speed;
      if (this.keysDown.has('arrowright') || this.keysDown.has('d')) vx += speed;
      if (this.keysDown.has('arrowup') || this.keysDown.has('w')) vy -= speed;
      if (this.keysDown.has('arrowdown') || this.keysDown.has('s')) vy += speed;

      if (vx !== 0 || vy !== 0) {
        const p = this.physics.dragged.body.position;
        this.physics.moveDraggedTo(p.x + vx * dt, p.y + vy * dt);
      }
    }

    _loop(timestamp) {
      const frameDt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastFrameTime) / 1000));
      this.lastFrameTime = timestamp;

      const gfx = this.ui.saveData.settings.gfxQuality;

      if (this.state === 'menu') {
        this.ocean.update(frameDt, gfx);
        this.accumulator += frameDt;
        const step = 1 / 60;
        while (this.accumulator >= step) {
          this.physics.step(step);
          this.accumulator -= step;
        }
      } else if (this.state === 'playing' || this.state === 'sinking') {
        this.ocean.update(frameDt, gfx);
        if (this.state === 'playing') {
          this._handleKeyboardCrane(frameDt);
        }

        this.accumulator += frameDt;
        const fixedDt = 1 / 60;
        let lastStats = null;

        while (this.accumulator >= fixedDt) {
          const res = this.physics.step(fixedDt);
          lastStats = res.stats;

          if (this.state === 'playing') {
            if (res.shipFailed) {
              this.state = 'sinking';
              this.sinkingTimer = 2.2;
              this.pendingFailureReason = res.shipFailed.reason;
              if (this.physics.dragged) this.physics.releaseDrag();
              break;
            }

            const loaded = this.physics.getLoadedContainers();
            this.mission.evaluateStep(fixedDt, lastStats, loaded, !!this.physics.dragged);

            if (this.mission.failureReason) {
              this.state = 'gameover';
              this.sound.playGameOver();
              this.ui.recordLevelAttempt(this.currentLevelId, this.mission.score);
              this.ui.showGameOver(
                this.currentLevel,
                this.mission.failureReason,
                this.mission.score,
                loaded.length,
                this.mission.targetCount,
                this.mission.droppedCount
              );
              break;
            }

            if (this.mission.completed) {
              this.state = 'complete';
              this.sound.playVictory();
              const results = this.mission.computeFinalResults(lastStats);
              this.ui.recordLevelWin(this.currentLevelId, results);
              this.ui.showMissionComplete(
                this.currentLevel,
                results,
                loaded.length,
                this.mission.targetCount
              );
              break;
            }
          }

          this.accumulator -= fixedDt;
        }

        if (this.state === 'playing' && lastStats) {
          if (lastStats.zone === 'danger') this.sound.playWarning();
          const loaded = this.physics.getLoadedContainers();
          this.ui.updateHUD(
            this.currentLevel,
            this.physics.ship,
            lastStats,
            this.mission,
            loaded.length,
            this.physics.dragged || this.selectedContainer
          );
        } else if (this.state === 'sinking') {
          this.sinkingTimer -= frameDt;
          if (this.sinkingTimer <= 0) {
            this.state = 'gameover';
            this.sound.playGameOver();
            const loaded = this.physics.getLoadedContainers();
            this.ui.recordLevelAttempt(this.currentLevelId, this.mission.score);
            this.ui.showGameOver(
              this.currentLevel,
              this.pendingFailureReason,
              this.mission.score,
              loaded.length,
              this.mission.targetCount,
              this.mission.droppedCount
            );
          }
        }
      }

      this._render(gfx);
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _render(gfx) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 1. Sky, Sun, Clouds, Distant Harbor, Back Ocean Layer
      this.ocean.drawBackdrop(ctx, gfx);

      // 2. Port Quay & Loading Dock (Left Side)
      this._drawPortDock(ctx);

      // 3. Cargo Ship
      if (this.physics.ship) {
        const showCenterZone = !!(this.currentLevel && this.currentLevel.requireCenterHeavy && this.state === 'playing');
        this.physics.ship.draw(ctx, this.ocean, showCenterZone);
      }

      // 4. Placement Preview Ghost (while dragging)
      if (this.state === 'playing' && this.physics.preview) {
        this._drawPlacementPreview(ctx, this.physics.preview);
      }

      // 5. Containers (non-dragged first, then dragged on top)
      for (const c of this.physics.containers) {
        if (c === this.physics.dragged) continue;
        c.draw(ctx, this.state === 'playing');
      }
      if (this.physics.dragged) {
        this._drawGantryCraneHook(ctx, this.physics.dragged);
        this.physics.dragged.draw(ctx, true);
      }

      // 6. Foreground Translucent Waves, Reflections, Splashes & Rain
      this.ocean.drawForeground(ctx, gfx);
    }

    _drawPortDock(ctx) {
      ctx.save();

      // Pier concrete support pilings into ocean
      ctx.fillStyle = '#1b263b';
      for (const px of [34, 118, 202, 294]) {
        ctx.fillRect(px, 508, 18, 302);
      }

      // Main quay concrete wall
      const dockGrad = ctx.createLinearGradient(0, 500, 0, LOGICAL_H);
      dockGrad.addColorStop(0, '#5c6b7c');
      dockGrad.addColorStop(0.18, '#3f4d5e');
      dockGrad.addColorStop(1, '#1d2733');
      ctx.fillStyle = dockGrad;
      ctx.fillRect(0, 500, 340, LOGICAL_H - 500);

      // Yellow/black harbor safety edge stripe
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(0, 500, 340, 8);
      ctx.fillStyle = '#1d2733';
      for (let sx = 12; sx < 335; sx += 28) {
        ctx.fillRect(sx, 500, 12, 8);
      }

      // Mooring bollard on dock edge
      ctx.fillStyle = '#212b38';
      ctx.fillRect(318, 486, 14, 14);
      ctx.fillRect(314, 484, 22, 5);

      // Dock label
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('PORT STAGING QUAY', 16, 530);

      // Overhead gantry crane beam along top of screen (aesthetic & trolley support)
      ctx.fillStyle = 'rgba(251, 133, 0, 0.25)';
      ctx.fillRect(0, 26, LOGICAL_W, 8);
      ctx.strokeStyle = 'rgba(255, 183, 3, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(LOGICAL_W, 26);
      ctx.moveTo(0, 34);
      ctx.lineTo(LOGICAL_W, 34);
      ctx.stroke();

      ctx.restore();
    }

    _drawGantryCraneHook(ctx, container) {
      const p = container.body.position;
      const topY = p.y - container.height / 2;

      ctx.save();
      // Overhead trolley carriage
      ctx.fillStyle = '#fb8500';
      ctx.strokeStyle = '#081c36';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x - 24, 18, 48, 22, 4);
      ctx.fill();
      ctx.stroke();

      // Twin crane cables down to spreader bar
      ctx.strokeStyle = '#dce8f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, 40);
      ctx.lineTo(p.x - container.width * 0.34, topY - 4);
      ctx.moveTo(p.x + 10, 40);
      ctx.lineTo(p.x + container.width * 0.34, topY - 4);
      ctx.stroke();

      // Spreader bar
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(p.x - container.width * 0.38, topY - 8, container.width * 0.76, 6);
      ctx.restore();
    }

    _drawPlacementPreview(ctx, prev) {
      const colorMap = {
        valid: { fill: 'rgba(56, 217, 117, 0.22)', stroke: '#38d975', text: '#5cf296' },
        warning: { fill: 'rgba(255, 183, 3, 0.24)', stroke: '#ffb703', text: '#ffd166' },
        invalid: { fill: 'rgba(230, 57, 70, 0.25)', stroke: '#e63946', text: '#ff7582' }
      };
      const style = colorMap[prev.status] || colorMap.valid;

      ctx.save();
      ctx.translate(prev.x, prev.y);
      ctx.rotate(prev.angle);

      ctx.fillStyle = style.fill;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.roundRect(-prev.width / 2, -prev.height / 2, prev.width, prev.height, 4);
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Status reason pill
      ctx.save();
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      const tw = ctx.measureText(prev.reason).width + 18;
      const pillY = prev.y - prev.height / 2 - 24;
      ctx.fillStyle = 'rgba(6, 20, 38, 0.9)';
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(prev.x - tw / 2, pillY - 12, tw, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(prev.reason, prev.x, pillY - 1);
      ctx.restore();
    }
  }

  // Boot once DOM is ready
  window.addEventListener('DOMContentLoaded', () => {
    global.CargoGame.instance = new CargoShipGame();
  });
})(window);
