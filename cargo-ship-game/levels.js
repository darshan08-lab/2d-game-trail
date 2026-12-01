/* ==========================================================================
   levels.js — 10 Progressive Levels, Ship Classes, Weather & Difficulty Specs
   ========================================================================== */
(function (global) {
  'use strict';

  const DIFFICULTY_MODIFIERS = {
    easy: {
      id: 'easy',
      label: 'EASY',
      waveMultiplier: 0.58,
      timeMultiplier: 1.35,
      massVariance: 0.85,
      stabilityTolerance: 1.25,
      maxTiltBonus: 4.5,
      scoreMultiplier: 0.85
    },
    medium: {
      id: 'medium',
      label: 'MEDIUM',
      waveMultiplier: 1.0,
      timeMultiplier: 1.0,
      massVariance: 1.0,
      stabilityTolerance: 1.0,
      maxTiltBonus: 0,
      scoreMultiplier: 1.0
    },
    hard: {
      id: 'hard',
      label: 'HARD',
      waveMultiplier: 1.42,
      timeMultiplier: 0.8,
      massVariance: 1.15,
      stabilityTolerance: 0.82,
      maxTiltBonus: -3.5,
      scoreMultiplier: 1.35
    }
  };

  const WEATHER_PRESETS = {
    calm: {
      id: 'calm',
      label: 'CALM',
      waveAmp: 4.5,
      waveFreq: 0.011,
      waveSpeed: 1.3,
      rockTorque: 0.08,
      skyTop: '#1665a8',
      skyBottom: '#8bd3f7',
      waterTop: '#1474b8',
      waterDeep: '#062b4f',
      rainCount: 0,
      cloudTint: 'rgba(255,255,255,0.88)'
    },
    medium: {
      id: 'medium',
      label: 'MODERATE',
      waveAmp: 10.5,
      waveFreq: 0.015,
      waveSpeed: 1.85,
      rockTorque: 0.22,
      skyTop: '#1f537d',
      skyBottom: '#7ea8c9',
      waterTop: '#105c94',
      waterDeep: '#05223d',
      rainCount: 0,
      cloudTint: 'rgba(232,240,248,0.8)'
    },
    strong: {
      id: 'strong',
      label: 'STRONG',
      waveAmp: 17.0,
      waveFreq: 0.019,
      waveSpeed: 2.35,
      rockTorque: 0.42,
      skyTop: '#173753',
      skyBottom: '#5a7f9c',
      waterTop: '#0c4b78',
      waterDeep: '#041a30',
      rainCount: 45,
      cloudTint: 'rgba(180,198,214,0.78)'
    },
    storm: {
      id: 'storm',
      label: 'STORM',
      waveAmp: 24.5,
      waveFreq: 0.023,
      waveSpeed: 2.85,
      rockTorque: 0.68,
      skyTop: '#0b192c',
      skyBottom: '#2d4761',
      waterTop: '#093859',
      waterDeep: '#02101f',
      rainCount: 110,
      cloudTint: 'rgba(110,126,145,0.86)'
    }
  };

  const SHIP_CLASSES = {
    feeder: {
      id: 'feeder',
      name: 'MV Harbor Belle',
      hullWidth: 460,
      hullHeight: 82,
      deckWidth: 360,
      bridgeLayout: 'stern', // bridge on far right
      bridgeWidth: 74,
      bridgeHeight: 96,
      maxCapacityTons: 170,
      restoringStiffness: 1.0,
      maxTiltDeg: 24,
      hullColor: '#d62828',
      hullStripe: '#ffb703',
      maxStackHeight: 3
    },
    atlantic: {
      id: 'atlantic',
      name: 'MV Atlantic Star',
      hullWidth: 540,
      hullHeight: 88,
      deckWidth: 430,
      bridgeLayout: 'stern',
      bridgeWidth: 82,
      bridgeHeight: 106,
      maxCapacityTons: 230,
      restoringStiffness: 1.18,
      maxTiltDeg: 23,
      hullColor: '#124e78',
      hullStripe: '#fb8500',
      maxStackHeight: 3
    },
    horizon: {
      id: 'horizon',
      name: 'MV Pacific Horizon',
      hullWidth: 580,
      hullHeight: 86,
      deckWidth: 480,
      bridgeLayout: 'center', // bridge in center splits Fore & Aft cargo bays!
      bridgeWidth: 68,
      bridgeHeight: 102,
      maxCapacityTons: 250,
      restoringStiffness: 1.12,
      maxTiltDeg: 22,
      hullColor: '#0d3b66',
      hullStripe: '#ffd166',
      maxStackHeight: 3
    },
    titan: {
      id: 'titan',
      name: 'MV Titan Carrier',
      hullWidth: 620,
      hullHeight: 96,
      deckWidth: 510,
      bridgeLayout: 'stern',
      bridgeWidth: 86,
      bridgeHeight: 114,
      maxCapacityTons: 320,
      restoringStiffness: 1.3,
      maxTiltDeg: 22,
      hullColor: '#b51724',
      hullStripe: '#ffffff',
      maxStackHeight: 4
    },
    sovereign: {
      id: 'sovereign',
      name: 'MV Sovereign Sea',
      hullWidth: 680,
      hullHeight: 102,
      deckWidth: 570,
      bridgeLayout: 'stern',
      bridgeWidth: 90,
      bridgeHeight: 120,
      maxCapacityTons: 400,
      restoringStiffness: 1.42,
      maxTiltDeg: 21,
      hullColor: '#081c36',
      hullStripe: '#ff8800',
      maxStackHeight: 4
    }
  };

  // Container templates: color + size + mass
  // Colors: green (light), blue (standard), yellow (bulk), orange (industrial), red (heavy)
  const LEVELS = [
    {
      id: 1,
      name: 'Harbor Dawn',
      shipClass: 'feeder',
      weather: 'calm',
      timeLimit: 150,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Load 5 Containers',
      missionDesc: 'Load all 5 containers safely onto MV Harbor Belle and balance the deck.',
      cargo: [
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'blue', size: 'small', mass: 14 },
        { color: 'yellow', size: 'medium', mass: 20 },
        { color: 'green', size: 'small', mass: 10 }
      ]
    },
    {
      id: 2,
      name: 'Steady Bearing',
      shipClass: 'feeder',
      weather: 'calm',
      timeLimit: 180,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 35,
      missionTitle: 'Load 8 Containers Without Losing Balance',
      missionDesc: 'Load 8 containers and never let ship stability drop into the RED danger zone (<35%).',
      cargo: [
        { color: 'green', size: 'small', mass: 10 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'yellow', size: 'medium', mass: 22 },
        { color: 'yellow', size: 'small', mass: 18 },
        { color: 'orange', size: 'medium', mass: 24 },
        { color: 'green', size: 'medium', mass: 12 }
      ]
    },
    {
      id: 3,
      name: 'Heavy Core',
      shipClass: 'atlantic',
      weather: 'calm',
      timeLimit: 185,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: true,
      minStabilityFloor: 0,
      missionTitle: 'Center Heavy Cargo',
      missionDesc: 'Load 7 containers. Place heavy Red/Orange containers (>=28t) in the center zone of the deck.',
      cargo: [
        { color: 'red', size: 'large', mass: 36 },
        { color: 'orange', size: 'large', mass: 30 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'green', size: 'small', mass: 10 },
        { color: 'green', size: 'small', mass: 10 },
        { color: 'yellow', size: 'medium', mass: 22 }
      ]
    },
    {
      id: 4,
      name: 'Express Departure',
      shipClass: 'atlantic',
      weather: 'calm',
      timeLimit: 100,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Beat the Tide Clock',
      missionDesc: 'Load 8 mixed containers rapidly before the harbor departure timer expires.',
      cargo: [
        { color: 'yellow', size: 'large', mass: 24 },
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'blue', size: 'large', mass: 20 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'small', mass: 9 },
        { color: 'red', size: 'medium', mass: 32 },
        { color: 'yellow', size: 'medium', mass: 20 }
      ]
    },
    {
      id: 5,
      name: 'Choppy Strait',
      shipClass: 'horizon',
      weather: 'medium',
      timeLimit: 190,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Moderate Wave Loading',
      missionDesc: 'Balance fore and aft bays around the center bridge during moderate ocean swells.',
      cargo: [
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'yellow', size: 'small', mass: 18 },
        { color: 'yellow', size: 'small', mass: 18 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'medium', mass: 12 }
      ]
    },
    {
      id: 6,
      name: 'Mixed Freight',
      shipClass: 'titan',
      weather: 'medium',
      timeLimit: 210,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Transport Mixed-Weight Freight',
      missionDesc: 'Load 10 containers ranging from 8t ultralight to 40t heavy cargo safely.',
      cargo: [
        { color: 'red', size: 'large', mass: 40 },
        { color: 'red', size: 'medium', mass: 34 },
        { color: 'orange', size: 'large', mass: 30 },
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'yellow', size: 'medium', mass: 22 },
        { color: 'yellow', size: 'small', mass: 18 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'blue', size: 'small', mass: 14 },
        { color: 'green', size: 'small', mass: 8 },
        { color: 'green', size: 'small', mass: 10 }
      ]
    },
    {
      id: 7,
      name: 'Precision Crane',
      shipClass: 'titan',
      weather: 'medium',
      timeLimit: 200,
      allowRearrange: true,
      maxMoves: 10,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Limited Crane Moves',
      missionDesc: 'Load 8 containers and balance the ship using at most 10 crane lifts total.',
      cargo: [
        { color: 'red', size: 'large', mass: 36 },
        { color: 'orange', size: 'medium', mass: 28 },
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'yellow', size: 'large', mass: 24 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'small', mass: 10 }
      ]
    },
    {
      id: 8,
      name: 'Gale Force',
      shipClass: 'horizon',
      weather: 'strong',
      timeLimit: 210,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: null,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Storm-Front Operations',
      missionDesc: 'Load 9 containers onto fore and aft holds while battling strong gale waves.',
      cargo: [
        { color: 'red', size: 'medium', mass: 32 },
        { color: 'orange', size: 'large', mass: 30 },
        { color: 'orange', size: 'medium', mass: 25 },
        { color: 'yellow', size: 'medium', mass: 22 },
        { color: 'yellow', size: 'medium', mass: 20 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'blue', size: 'small', mass: 14 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'small', mass: 10 }
      ]
    },
    {
      id: 9,
      name: 'Zero Loss Protocol',
      shipClass: 'atlantic',
      weather: 'strong',
      timeLimit: 215,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: 0,
      requireCenterHeavy: false,
      minStabilityFloor: 0,
      missionTitle: 'Zero Dropped Containers',
      missionDesc: 'Load 10 containers in rough seas without losing a single container overboard.',
      cargo: [
        { color: 'red', size: 'large', mass: 36 },
        { color: 'orange', size: 'medium', mass: 28 },
        { color: 'orange', size: 'medium', mass: 26 },
        { color: 'yellow', size: 'large', mass: 24 },
        { color: 'yellow', size: 'medium', mass: 20 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'small', mass: 10 },
        { color: 'green', size: 'small', mass: 9 }
      ]
    },
    {
      id: 10,
      name: 'Sovereign Storm',
      shipClass: 'sovereign',
      weather: 'storm',
      timeLimit: 250,
      allowRearrange: true,
      maxMoves: null,
      maxDrops: 1,
      requireCenterHeavy: true,
      minStabilityFloor: 20,
      missionTitle: 'Flagship Storm Challenge',
      missionDesc: 'Load all 12 containers onto MV Sovereign Sea in a raging storm. Keep heavy freight centered!',
      cargo: [
        { color: 'red', size: 'large', mass: 42 },
        { color: 'red', size: 'large', mass: 38 },
        { color: 'orange', size: 'large', mass: 32 },
        { color: 'orange', size: 'medium', mass: 28 },
        { color: 'yellow', size: 'large', mass: 26 },
        { color: 'yellow', size: 'medium', mass: 22 },
        { color: 'yellow', size: 'medium', mass: 20 },
        { color: 'blue', size: 'medium', mass: 18 },
        { color: 'blue', size: 'medium', mass: 16 },
        { color: 'blue', size: 'small', mass: 14 },
        { color: 'green', size: 'medium', mass: 12 },
        { color: 'green', size: 'small', mass: 9 }
      ]
    }
  ];

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.DIFFICULTY_MODIFIERS = DIFFICULTY_MODIFIERS;
  global.CargoGame.WEATHER_PRESETS = WEATHER_PRESETS;
  global.CargoGame.SHIP_CLASSES = SHIP_CLASSES;
  global.CargoGame.LEVELS = LEVELS;
})(window);
