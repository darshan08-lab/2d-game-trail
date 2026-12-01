/* ==========================================================================
   missions.js — Mission Objectives, Verification, Scoring & Star Ratings
   ========================================================================== */
(function (global) {
  'use strict';

  class MissionTracker {
    constructor(levelConfig, difficultyMod) {
      this.level = levelConfig;
      this.diff = difficultyMod;

      this.targetCount = levelConfig.cargo.length;
      this.timeLimit = Math.round(levelConfig.timeLimit * difficultyMod.timeMultiplier);
      this.timeRemaining = this.timeLimit;
      this.elapsedTime = 0;

      this.score = 0;
      this.movesUsed = 0;
      this.droppedCount = 0;
      this.failedPlacements = 0;

      this.minStabilityObserved = 100;
      this.lowStabilityPenaltyAccum = 0;
      this.settleHoldTimer = 0; // Requires 2.0s stable deck after loading final container
      this.settleRequiredSeconds = 2.0;

      this.loadedSet = new Set(); // tracks container IDs that already earned first-load bonus
      this.failureReason = null;
      this.completed = false;
    }

    registerMove() {
      this.movesUsed++;
      if (this.level.maxMoves !== null && this.movesUsed > this.level.maxMoves) {
        this.failureReason = `Exceeded the ${this.level.maxMoves}-move crane limit!`;
      }
    }

    registerDropOverboard(container) {
      this.droppedCount++;
      this.score = Math.max(0, this.score - 150);
      if (this.level.maxDrops !== null && this.droppedCount > this.level.maxDrops) {
        this.failureReason =
          this.level.maxDrops === 0
            ? 'Zero Loss Protocol violated: a container fell overboard!'
            : `Too many containers lost overboard (${this.droppedCount}).`;
      }
    }

    registerFailedPlacement() {
      this.failedPlacements++;
      this.score = Math.max(0, this.score - 25);
    }

    registerContainerLoaded(container, stabilityData, isCenterSpot) {
      if (!this.loadedSet.has(container.id)) {
        this.loadedSet.add(container.id);
        let pts = 150;
        if (stabilityData.stabilityPct >= 75) pts += 75;
        else if (stabilityData.stabilityPct >= 55) pts += 35;
        if (isCenterSpot) pts += 40;
        this.score += Math.round(pts * this.diff.scoreMultiplier);
      }
    }

    evaluateStep(dt, shipStats, loadedContainers, isDragging) {
      if (this.completed || this.failureReason) return;

      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      if (shipStats.stabilityPct < this.minStabilityObserved) {
        this.minStabilityObserved = shipStats.stabilityPct;
      }

      // Check Mission 2 style floor constraint
      if (
        this.level.minStabilityFloor > 0 &&
        shipStats.stabilityPct < this.level.minStabilityFloor
      ) {
        this.failureReason = `Stability dropped below ${this.level.minStabilityFloor}% (${Math.round(shipStats.stabilityPct)}%)!`;
        return;
      }

      // Deduct small score ticks when lingering in red danger zone
      if (shipStats.zone === 'danger') {
        this.lowStabilityPenaltyAccum += dt;
        if (this.lowStabilityPenaltyAccum >= 1.0) {
          this.lowStabilityPenaltyAccum -= 1.0;
          this.score = Math.max(0, this.score - 20);
        }
      }

      if (this.timeRemaining <= 0) {
        this.failureReason = 'Mission timer expired before cargo loading completed!';
        return;
      }

      // Check if all required containers (or remaining non-dropped containers if drops allowed) are loaded
      const loadedCount = loadedContainers.length;
      const allCargoAccounted = loadedCount >= this.targetCount;

      if (!allCargoAccounted || isDragging) {
        this.settleHoldTimer = 0;
        return;
      }

      // Verify heavy-center mission rule if active
      if (this.level.requireCenterHeavy) {
        const offCenterHeavy = loadedContainers.some((c) => {
          if (c.mass < 28) return false;
          const relX = Math.abs(c.body.position.x - shipStats.shipX);
          return relX > shipStats.deckWidth * 0.28;
        });
        if (offCenterHeavy) {
          this.settleHoldTimer = 0;
          return;
        }
      }

      // Must not be in critical danger zone while finishing
      if (shipStats.zone === 'danger' || Math.abs(shipStats.tiltDeg) > shipStats.maxTiltDeg * 0.72) {
        this.settleHoldTimer = 0;
        return;
      }

      this.settleHoldTimer += dt;
      if (this.settleHoldTimer >= this.settleRequiredSeconds) {
        this.completed = true;
      }
    }

    computeFinalResults(shipStats) {
      const timeBonus = Math.round(this.timeRemaining * 6 * this.diff.scoreMultiplier);
      const balanceBonus = Math.round(shipStats.stabilityPct * 5 * this.diff.scoreMultiplier);
      const noDropBonus = this.droppedCount === 0 ? Math.round(250 * this.diff.scoreMultiplier) : 0;
      const finalScore = Math.max(0, this.score + timeBonus + balanceBonus + noDropBonus);

      let stars = 1;
      if (shipStats.stabilityPct >= 65 && this.timeRemaining >= this.timeLimit * 0.25 && this.droppedCount === 0) {
        stars = 2;
      }
      if (shipStats.stabilityPct >= 82 && this.timeRemaining >= this.timeLimit * 0.4 && this.droppedCount === 0) {
        stars = 3;
      }

      return {
        finalScore,
        timeBonus,
        balanceBonus,
        noDropBonus,
        stars,
        stabilityPct: Math.round(shipStats.stabilityPct)
      };
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.MissionTracker = MissionTracker;
})(window);
