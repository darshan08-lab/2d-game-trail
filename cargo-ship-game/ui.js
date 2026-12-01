/* ==========================================================================
   ui.js — Menu Navigation, HUD Bindings, LocalStorage Save/Load & Modals
   ========================================================================== */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'cargoShipBalanceOcean_save_v1';

  class UIManager {
    constructor(callbacks) {
      this.cb = callbacks;
      this.saveData = this.loadProgress();
      this._cacheElements();
      this._bindEvents();
      this.syncSettingsUI();
      this.refreshMenuStats();
    }

    getDefaultSave() {
      return {
        unlockedLevel: 1,
        lastPlayedLevel: 1,
        levelStats: {},
        settings: {
          difficulty: 'medium',
          soundEnabled: true,
          musicVolume: 0.55,
          sfxVolume: 0.75,
          gfxQuality: 'high'
        }
      };
    }

    loadProgress() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return this.getDefaultSave();
        const parsed = JSON.parse(raw);
        const def = this.getDefaultSave();
        return {
          unlockedLevel: Math.max(1, Math.min(global.CargoGame.LEVELS.length, parsed.unlockedLevel || 1)),
          lastPlayedLevel: parsed.lastPlayedLevel || 1,
          levelStats: parsed.levelStats || {},
          settings: { ...def.settings, ...(parsed.settings || {}) }
        };
      } catch (e) {
        return this.getDefaultSave();
      }
    }

    saveProgress() {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
      } catch (e) {
        // Ignore storage quota errors cleanly
      }
    }

    resetProgress() {
      const currentSettings = { ...this.saveData.settings };
      this.saveData = this.getDefaultSave();
      this.saveData.settings = currentSettings;
      this.saveProgress();
      this.refreshMenuStats();
      this.renderLevelsGrid();
      this.showToast('Saved progress has been reset.');
    }

    recordLevelWin(levelId, results) {
      const prev = this.saveData.levelStats[levelId] || { bestScore: 0, stars: 0, completed: false };
      this.saveData.levelStats[levelId] = {
        bestScore: Math.max(prev.bestScore, results.finalScore),
        stars: Math.max(prev.stars, results.stars),
        completed: true
      };
      this.saveData.lastPlayedLevel = levelId;
      if (levelId >= this.saveData.unlockedLevel && levelId < global.CargoGame.LEVELS.length) {
        this.saveData.unlockedLevel = levelId + 1;
      }
      this.saveProgress();
      this.refreshMenuStats();
    }

    recordLevelAttempt(levelId, score) {
      this.saveData.lastPlayedLevel = levelId;
      const prev = this.saveData.levelStats[levelId] || { bestScore: 0, stars: 0, completed: false };
      if (score > prev.bestScore) {
        this.saveData.levelStats[levelId] = { ...prev, bestScore: score };
      }
      this.saveProgress();
    }

    _cacheElements() {
      this.screens = {
        loading: document.getElementById('screen-loading'),
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        howto: document.getElementById('screen-howto'),
        settings: document.getElementById('screen-settings'),
        credits: document.getElementById('screen-credits'),
        pause: document.getElementById('screen-pause'),
        complete: document.getElementById('screen-complete'),
        gameover: document.getElementById('screen-gameover')
      };

      this.hud = document.getElementById('hud-overlay');
      this.loadingFill = document.getElementById('loading-bar-fill');
      this.loadingStatus = document.getElementById('loading-status');

      this.els = {
        btnPlay: document.getElementById('btn-play'),
        btnContinue: document.getElementById('btn-continue'),
        btnContinueLabel: document.getElementById('btn-continue-label'),
        btnLevels: document.getElementById('btn-levels'),
        btnHowto: document.getElementById('btn-howto'),
        btnSettings: document.getElementById('btn-settings'),
        btnCredits: document.getElementById('btn-credits'),
        btnMenuSound: document.getElementById('btn-menu-sound'),
        menuSoundIcon: document.getElementById('menu-sound-icon'),
        menuDiffBadge: document.getElementById('menu-difficulty-badge'),
        menuProgBadge: document.getElementById('menu-progress-badge'),
        menuTotalScore: document.getElementById('menu-total-score'),

        levelsGrid: document.getElementById('levels-grid'),
        levelDiffSelector: document.getElementById('level-diff-selector'),
        settingsDiffSelector: document.getElementById('settings-diff-selector'),
        settingsGfxSelector: document.getElementById('settings-gfx-selector'),
        soundToggle: document.getElementById('setting-sound-toggle'),
        musicSlider: document.getElementById('setting-music-vol'),
        musicVal: document.getElementById('setting-music-val'),
        sfxSlider: document.getElementById('setting-sfx-vol'),
        sfxVal: document.getElementById('setting-sfx-val'),
        btnResetProgress: document.getElementById('btn-reset-progress'),

        // HUD elements
        hudLevelBadge: document.getElementById('hud-level-badge'),
        hudShipName: document.getElementById('hud-ship-name'),
        hudWeatherBadge: document.getElementById('hud-weather-badge'),
        hudMissionTitle: document.getElementById('hud-mission-title'),
        hudMissionDesc: document.getElementById('hud-mission-desc'),
        hudMissionBar: document.getElementById('hud-mission-bar'),
        hudContainerCount: document.getElementById('hud-container-count'),
        hudStabilityZone: document.getElementById('hud-stability-zone'),
        hudStabilityPct: document.getElementById('hud-stability-pct'),
        hudStabilityBar: document.getElementById('hud-stability-bar'),
        hudTiltDeg: document.getElementById('hud-tilt-deg'),
        hudLeftWeight: document.getElementById('hud-left-weight'),
        hudRightWeight: document.getElementById('hud-right-weight'),
        hudBalanceMarker: document.getElementById('hud-balance-marker'),
        hudCargoWeight: document.getElementById('hud-cargo-weight'),
        hudMaxWeight: document.getElementById('hud-max-weight'),
        hudMovesWrap: document.getElementById('hud-moves-wrap'),
        hudMovesLeft: document.getElementById('hud-moves-left'),
        hudScore: document.getElementById('hud-score'),
        hudTimer: document.getElementById('hud-timer'),
        hudWarningBanner: document.getElementById('hud-warning-banner'),
        hudWarningText: document.getElementById('hud-warning-text'),
        selectedSwatch: document.getElementById('selected-color-swatch'),
        selectedName: document.getElementById('selected-name'),
        selectedSpecs: document.getElementById('selected-specs'),

        btnHudSound: document.getElementById('btn-hud-sound'),
        btnHudRestart: document.getElementById('btn-hud-restart'),
        btnHudPause: document.getElementById('btn-hud-pause'),

        // Pause
        pauseMissionInfo: document.getElementById('pause-mission-info'),
        btnResume: document.getElementById('btn-resume'),
        btnPauseRestart: document.getElementById('btn-pause-restart'),
        btnPauseSettings: document.getElementById('btn-pause-settings'),
        btnPauseMenu: document.getElementById('btn-pause-menu'),

        // Complete
        completeTitle: document.getElementById('complete-title'),
        completeStars: document.getElementById('complete-stars'),
        completeScore: document.getElementById('complete-score'),
        completeBest: document.getElementById('complete-best'),
        completeLoaded: document.getElementById('complete-loaded'),
        completeStability: document.getElementById('complete-stability'),
        completeTimeBonus: document.getElementById('complete-time-bonus'),
        completeBalanceBonus: document.getElementById('complete-balance-bonus'),
        btnNextLevel: document.getElementById('btn-next-level'),
        btnCompleteReplay: document.getElementById('btn-complete-replay'),
        btnCompleteMenu: document.getElementById('btn-complete-menu'),

        // Game Over
        gameoverTitle: document.getElementById('gameover-title'),
        gameoverReason: document.getElementById('gameover-reason'),
        gameoverScore: document.getElementById('gameover-score'),
        gameoverBest: document.getElementById('gameover-best'),
        gameoverLoaded: document.getElementById('gameover-loaded'),
        gameoverDropped: document.getElementById('gameover-dropped'),
        btnGameoverRestart: document.getElementById('btn-gameover-restart'),
        btnGameoverMenu: document.getElementById('btn-gameover-menu'),

        toastContainer: document.getElementById('toast-container')
      };
    }

    _bindEvents() {
      const clickSfx = () => this.cb.onClickSfx && this.cb.onClickSfx();

      this.els.btnPlay.addEventListener('click', () => {
        clickSfx();
        this.cb.onStartLevel(1);
      });

      this.els.btnContinue.addEventListener('click', () => {
        clickSfx();
        const target = Math.min(
          global.CargoGame.LEVELS.length,
          Math.max(1, this.saveData.unlockedLevel)
        );
        this.cb.onStartLevel(target);
      });

      this.els.btnLevels.addEventListener('click', () => {
        clickSfx();
        this.renderLevelsGrid();
        this.openModal('levels');
      });

      this.els.btnHowto.addEventListener('click', () => {
        clickSfx();
        this.openModal('howto');
      });

      this.els.btnSettings.addEventListener('click', () => {
        clickSfx();
        this.syncSettingsUI();
        this.openModal('settings');
      });

      this.els.btnCredits.addEventListener('click', () => {
        clickSfx();
        this.openModal('credits');
      });

      this.els.btnMenuSound.addEventListener('click', () => {
        this.toggleSound();
      });

      this.els.btnHudSound.addEventListener('click', () => {
        this.toggleSound();
      });

      this.els.btnHudRestart.addEventListener('click', () => {
        clickSfx();
        this.cb.onRestartLevel();
      });

      this.els.btnHudPause.addEventListener('click', () => {
        clickSfx();
        this.cb.onPauseToggle();
      });

      this.els.btnResume.addEventListener('click', () => {
        clickSfx();
        this.cb.onResume();
      });

      this.els.btnPauseRestart.addEventListener('click', () => {
        clickSfx();
        this.hideAllModals();
        this.cb.onRestartLevel();
      });

      this.els.btnPauseSettings.addEventListener('click', () => {
        clickSfx();
        this.syncSettingsUI();
        this.openModal('settings');
      });

      this.els.btnPauseMenu.addEventListener('click', () => {
        clickSfx();
        this.cb.onReturnToMenu();
      });

      this.els.btnNextLevel.addEventListener('click', () => {
        clickSfx();
        this.cb.onNextLevel();
      });

      this.els.btnCompleteReplay.addEventListener('click', () => {
        clickSfx();
        this.cb.onRestartLevel();
      });

      this.els.btnCompleteMenu.addEventListener('click', () => {
        clickSfx();
        this.cb.onReturnToMenu();
      });

      this.els.btnGameoverRestart.addEventListener('click', () => {
        clickSfx();
        this.cb.onRestartLevel();
      });

      this.els.btnGameoverMenu.addEventListener('click', () => {
        clickSfx();
        this.cb.onReturnToMenu();
      });

      // Modal close buttons
      document.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => {
          clickSfx();
          const targetId = btn.getAttribute('data-close');
          const el = document.getElementById(targetId);
          if (el) el.classList.remove('active');
        });
      });

      // Difficulty selectors (both in Settings & Level Select)
      const bindDiffGroup = (container) => {
        container.querySelectorAll('.seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            clickSfx();
            const diff = btn.dataset.diff;
            this.saveData.settings.difficulty = diff;
            this.saveProgress();
            this.syncSettingsUI();
            this.refreshMenuStats();
            this.cb.onSettingsChanged(this.saveData.settings);
          });
        });
      };
      bindDiffGroup(this.els.levelDiffSelector);
      bindDiffGroup(this.els.settingsDiffSelector);

      // Graphics quality selector
      this.els.settingsGfxSelector.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          clickSfx();
          this.saveData.settings.gfxQuality = btn.dataset.gfx;
          this.saveProgress();
          this.syncSettingsUI();
          this.cb.onSettingsChanged(this.saveData.settings);
        });
      });

      // Audio controls
      this.els.soundToggle.addEventListener('change', (e) => {
        this.saveData.settings.soundEnabled = e.target.checked;
        this.saveProgress();
        this.syncSettingsUI();
        this.cb.onSettingsChanged(this.saveData.settings);
      });

      this.els.musicSlider.addEventListener('input', (e) => {
        const v = Number(e.target.value) / 100;
        this.saveData.settings.musicVolume = v;
        this.els.musicVal.textContent = `${e.target.value}%`;
        this.saveProgress();
        this.cb.onSettingsChanged(this.saveData.settings);
      });

      this.els.sfxSlider.addEventListener('input', (e) => {
        const v = Number(e.target.value) / 100;
        this.saveData.settings.sfxVolume = v;
        this.els.sfxVal.textContent = `${e.target.value}%`;
        this.saveProgress();
        this.cb.onSettingsChanged(this.saveData.settings);
      });

      this.els.btnResetProgress.addEventListener('click', () => {
        clickSfx();
        this.resetProgress();
      });
    }

    toggleSound() {
      this.saveData.settings.soundEnabled = !this.saveData.settings.soundEnabled;
      this.saveProgress();
      this.syncSettingsUI();
      this.cb.onSettingsChanged(this.saveData.settings);
    }

    syncSettingsUI() {
      const s = this.saveData.settings;
      this.els.soundToggle.checked = s.soundEnabled;
      this.els.musicSlider.value = Math.round(s.musicVolume * 100);
      this.els.musicVal.textContent = `${Math.round(s.musicVolume * 100)}%`;
      this.els.sfxSlider.value = Math.round(s.sfxVolume * 100);
      this.els.sfxVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;

      const icon = s.soundEnabled ? '&#128266;' : '&#128263;';
      this.els.menuSoundIcon.innerHTML = icon;
      this.els.btnHudSound.innerHTML = icon;

      [this.els.levelDiffSelector, this.els.settingsDiffSelector].forEach((grp) => {
        grp.querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.diff === s.difficulty);
        });
      });

      this.els.settingsGfxSelector.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.gfx === s.gfxQuality);
      });
    }

    refreshMenuStats() {
      const totalLevels = global.CargoGame.LEVELS.length;
      const unlocked = this.saveData.unlockedLevel;
      const completedCount = Object.values(this.saveData.levelStats).filter((v) => v.completed).length;
      const totalScore = Object.values(this.saveData.levelStats).reduce((acc, v) => acc + (v.bestScore || 0), 0);

      this.els.menuDiffBadge.textContent = this.saveData.settings.difficulty.toUpperCase();
      this.els.menuProgBadge.textContent = `${completedCount} / ${totalLevels} Cleared`;
      this.els.menuTotalScore.textContent = totalScore.toLocaleString();

      if (unlocked > 1 || completedCount > 0) {
        this.els.btnContinueLabel.textContent = `Continue Game (Level ${unlocked})`;
      } else {
        this.els.btnContinueLabel.textContent = 'Continue Game (Level 1)';
      }
    }

    renderLevelsGrid() {
      const grid = this.els.levelsGrid;
      grid.innerHTML = '';
      const levels = global.CargoGame.LEVELS;

      levels.forEach((lvl) => {
        const unlocked = lvl.id <= this.saveData.unlockedLevel;
        const stat = this.saveData.levelStats[lvl.id] || { bestScore: 0, stars: 0, completed: false };
        const shipName = global.CargoGame.SHIP_CLASSES[lvl.shipClass].name;
        const weather = global.CargoGame.WEATHER_PRESETS[lvl.weather].label;

        const tile = document.createElement('button');
        tile.className = `level-tile${unlocked ? '' : ' locked'}`;
        tile.disabled = !unlocked;

        const starsStr = [1, 2, 3]
          .map((i) => (i <= stat.stars ? '&#9733;' : '&#9734;'))
          .join('');

        tile.innerHTML = `
          <div class="level-tile-top">
            <span>LEVEL ${lvl.id}</span>
            <span>${unlocked ? weather : '&#128274;'}</span>
          </div>
          <div class="level-tile-name">${lvl.name}</div>
          <div class="level-tile-meta">${shipName} &bull; ${lvl.cargo.length} crates</div>
          <div class="level-tile-meta">Best: ${stat.bestScore.toLocaleString()}</div>
          <div class="level-tile-stars">${starsStr}</div>
        `;

        if (unlocked) {
          tile.addEventListener('click', () => {
            this.cb.onClickSfx && this.cb.onClickSfx();
            this.hideAllModals();
            this.cb.onStartLevel(lvl.id);
          });
        }
        grid.appendChild(tile);
      });
    }

    setLoadingProgress(pct, text) {
      this.loadingFill.style.width = `${pct}%`;
      this.loadingStatus.textContent = text;
    }

    showScreen(name) {
      Object.values(this.screens).forEach((s) => s.classList.remove('active'));
      if (name && this.screens[name]) {
        this.screens[name].classList.add('active');
      }
      const inGame = name === null || name === 'pause' || name === 'complete' || name === 'gameover';
      this.hud.classList.toggle('hidden', !inGame);
    }

    openModal(name) {
      if (this.screens[name]) {
        this.screens[name].classList.add('active');
      }
    }

    hideAllModals() {
      ['levels', 'howto', 'settings', 'credits', 'pause', 'complete', 'gameover'].forEach((k) => {
        this.screens[k].classList.remove('active');
      });
    }

    updateHUD(levelConfig, ship, stats, mission, loadedCount, selectedContainer) {
      const weather = global.CargoGame.WEATHER_PRESETS[levelConfig.weather];
      this.els.hudLevelBadge.textContent = `LVL ${levelConfig.id}`;
      this.els.hudShipName.textContent = ship.spec.name;
      this.els.hudWeatherBadge.textContent = weather.label;

      this.els.hudMissionTitle.textContent = levelConfig.missionTitle;
      this.els.hudMissionDesc.textContent = levelConfig.missionDesc;

      const pctDone = Math.min(100, (loadedCount / mission.targetCount) * 100);
      this.els.hudMissionBar.style.width = `${pctDone}%`;
      this.els.hudContainerCount.textContent = `${loadedCount} / ${mission.targetCount}`;

      // Stability meter & zone
      const stab = Math.round(stats.stabilityPct);
      this.els.hudStabilityPct.textContent = `${stab}%`;
      this.els.hudStabilityBar.style.width = `${stab}%`;
      this.els.hudTiltDeg.textContent = `${stats.tiltDeg.toFixed(1)}°`;

      const barColor =
        stats.zone === 'safe' ? '#38d975' : stats.zone === 'warning' ? '#ffb703' : '#e63946';
      this.els.hudStabilityBar.style.backgroundColor = barColor;

      this.els.hudStabilityZone.className = `zone-badge zone-${stats.zone}`;
      this.els.hudStabilityZone.textContent =
        stats.zone === 'safe' ? 'SAFE' : stats.zone === 'warning' ? 'WARNING' : 'DANGER';

      // Left / Right Balance bar
      this.els.hudLeftWeight.textContent = `L: ${stats.leftWeight}t`;
      this.els.hudRightWeight.textContent = `R: ${stats.rightWeight}t`;
      const markerPct = 50 + stats.balanceNorm * 46;
      this.els.hudBalanceMarker.style.left = `${markerPct}%`;

      this.els.hudCargoWeight.textContent = `${stats.totalWeight}t`;
      this.els.hudMaxWeight.textContent = `${ship.maxCapacityTons}t`;

      if (levelConfig.maxMoves !== null) {
        this.els.hudMovesWrap.classList.remove('hidden');
        this.els.hudMovesLeft.textContent = Math.max(0, levelConfig.maxMoves - mission.movesUsed);
      } else {
        this.els.hudMovesWrap.classList.add('hidden');
      }

      // Score & Timer
      this.els.hudScore.textContent = mission.score.toLocaleString();
      const secs = Math.ceil(mission.timeRemaining);
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      this.els.hudTimer.textContent = `${mm}:${ss}`;
      this.els.hudTimer.classList.toggle('timer-urgent', secs <= 20);

      // Warning Banner
      if (stats.zone === 'danger') {
        this.els.hudWarningBanner.classList.remove('hidden');
        this.els.hudWarningText.textContent =
          `DANGER: TILT ${Math.abs(stats.tiltDeg).toFixed(1)}° — REBALANCE CARGO IMMEDIATELY!`;
      } else if (mission.settleHoldTimer > 0) {
        this.els.hudWarningBanner.classList.remove('hidden');
        this.els.hudWarningText.textContent =
          `HOLDING TRIM... ${(mission.settleRequiredSeconds - mission.settleHoldTimer).toFixed(1)}s`;
      } else {
        this.els.hudWarningBanner.classList.add('hidden');
      }

      // Selected Container Card
      if (selectedContainer) {
        this.els.selectedSwatch.style.background = selectedContainer.palette.fill;
        this.els.selectedName.textContent = `${selectedContainer.palette.name} (${selectedContainer.code})`;
        this.els.selectedSpecs.textContent =
          `Weight: ${selectedContainer.mass}t • Size: ${selectedContainer.dims.label} • Status: ${selectedContainer.state.toUpperCase()}`;
      } else {
        this.els.selectedSwatch.style.background = '#335c81';
        this.els.selectedName.textContent = 'No Container Selected';
        this.els.selectedSpecs.textContent =
          'Click & drag a container, or press Tab + Space to use keyboard crane';
      }
    }

    showPause(levelConfig) {
      this.els.pauseMissionInfo.textContent = `Level ${levelConfig.id} — ${levelConfig.name}`;
      this.openModal('pause');
    }

    showMissionComplete(levelConfig, results, loadedCount, targetCount) {
      const stat = this.saveData.levelStats[levelConfig.id] || { bestScore: results.finalScore };
      this.els.completeTitle.textContent = `${levelConfig.name} Cleared!`;
      this.els.completeScore.textContent = results.finalScore.toLocaleString();
      this.els.completeBest.textContent = stat.bestScore.toLocaleString();
      this.els.completeLoaded.textContent = `${loadedCount} / ${targetCount}`;
      this.els.completeStability.textContent = `${results.stabilityPct}%`;
      this.els.completeTimeBonus.textContent = `+${results.timeBonus}`;
      this.els.completeBalanceBonus.textContent = `+${results.balanceBonus}`;

      const stars = this.els.completeStars.querySelectorAll('.star');
      stars.forEach((s, i) => {
        s.classList.toggle('earned', i < results.stars);
      });

      const hasNext = levelConfig.id < global.CargoGame.LEVELS.length;
      this.els.btnNextLevel.classList.toggle('hidden', !hasNext);
      this.openModal('complete');
    }

    showGameOver(levelConfig, reason, score, loadedCount, targetCount, droppedCount) {
      const stat = this.saveData.levelStats[levelConfig.id] || { bestScore: 0 };
      this.els.gameoverTitle.textContent = reason.includes('timer')
        ? 'Time Expired!'
        : reason.includes('sank')
          ? 'Ship Sank!'
          : 'Mission Failed!';
      this.els.gameoverReason.textContent = reason;
      this.els.gameoverScore.textContent = score.toLocaleString();
      this.els.gameoverBest.textContent = Math.max(score, stat.bestScore).toLocaleString();
      this.els.gameoverLoaded.textContent = `${loadedCount} / ${targetCount}`;
      this.els.gameoverDropped.textContent = `${droppedCount}`;
      this.openModal('gameover');
    }

    showToast(msg) {
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = msg;
      this.els.toastContainer.appendChild(el);
      setTimeout(() => el.remove(), 2600);
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.UIManager = UIManager;
})(window);
