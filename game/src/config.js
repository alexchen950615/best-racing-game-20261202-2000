// Tuning, palette, tracks and cars for Apex Drift GP — one file, no imports.
// All speeds are in world units per second; one world unit is roughly a metre.
export const STEP = 1 / 60;
export const BEST_KEY = 'apex-drift-gp-best';
export const LAPS = 3;
export const RACERS = 6;

export const VIEW = { width: 1280, height: 720 };

// Track centre-lines are Catmull-Rom control points in world units. Each track is a
// closed loop; the start/finish line sits at control point 0.
export const TRACKS = [
  {
    id: 'sunset',
    name: 'SUNSET LOOP',
    tag: 'Fast · flowing · learn the drift here',
    difficulty: 1,
    width: 150,
    points: [
      [0, -620], [520, -600], [880, -420], [980, -60], [820, 300],
      [560, 470], [140, 480], [-260, 420], [-620, 300], [-880, 60],
      [-860, -320], [-520, -560],
    ],
    sky: ['#2b1a4d', '#120a24'],
    grass: '#1d4d2e',
    grassAlt: '#1a4529',
    asphalt: '#33363e',
    edge: '#e8e8e8',
    kerbA: '#ff4757',
    kerbB: '#f5f6fa',
    accent: '#ffb142',
  },
  {
    id: 'harbor',
    name: 'HARBOR HAIRPINS',
    tag: 'Tight · brake early or kiss the wall',
    difficulty: 2,
    width: 132,
    points: [
      [0, -560], [420, -580], [760, -470], [820, -180], [560, -40],
      [700, 260], [420, 460], [60, 380], [-160, 520], [-520, 420],
      [-760, 180], [-640, -120], [-820, -380], [-420, -560],
    ],
    sky: ['#0d2b45', '#081426'],
    grass: '#274b63',
    grassAlt: '#224354',
    asphalt: '#3a3f47',
    edge: '#ffd32a',
    kerbA: '#ff6b81',
    kerbB: '#f5f6fa',
    accent: '#1e90ff',
  },
  {
    id: 'ridge',
    name: 'NEON RIDGE',
    tag: 'Long · S-curves · one flat-out straight',
    difficulty: 3,
    width: 140,
    points: [
      [0, -700], [620, -690], [1020, -520], [1080, -140], [820, 120],
      [980, 420], [560, 620], [80, 560], [-240, 700], [-700, 560],
      [-1020, 280], [-980, -140], [-700, -420], [-320, -620],
    ],
    sky: ['#3d0c4d', '#160423'],
    grass: '#232a4d',
    grassAlt: '#1f2544',
    asphalt: '#2f3240',
    edge: '#00d2ff',
    kerbA: '#e84118',
    kerbB: '#f5f6fa',
    accent: '#ff6b81',
  },
];

// Cars: same chassis, different silhouettes and stats. topSpeed is world units/s.
export const CARS = [
  {
    id: 'comet',
    name: 'COMET GT',
    tag: 'Balanced · forgiving',
    color: '#ffb142',
    dark: '#c77f0a',
    topSpeed: 560,
    accel: 430,
    grip: 3.4,
    brake: 700,
    steer: 2.9,
    shape: 'gt',
  },
  {
    id: 'falcon',
    name: 'FALCON S',
    tag: 'Fastest · slides wide',
    color: '#1e90ff',
    dark: '#0b5cad',
    topSpeed: 630,
    accel: 380,
    grip: 2.7,
    brake: 640,
    steer: 2.6,
    shape: 'f1',
  },
  {
    id: 'badger',
    name: 'BADGER X',
    tag: 'Grippy · rockets off the line',
    color: '#2ed573',
    dark: '#149a4b',
    topSpeed: 520,
    accel: 520,
    grip: 4.1,
    brake: 780,
    steer: 3.3,
    shape: 'rally',
  },
];

// The AI field: name, colour, car shape and skill (0..1). Skill bends top speed,
// steering error and how often they lift for a corner.
export const AI_DRIVERS = [
  { name: 'VEX', color: '#ff4757', dark: '#b81f2e', shape: 'f1', skill: 0.94 },
  { name: 'NOVA', color: '#eccc68', dark: '#a8871f', shape: 'gt', skill: 0.88 },
  { name: 'ORION', color: '#a55eea', dark: '#6c2fb0', shape: 'rally', skill: 0.82 },
  { name: 'JUNO', color: '#ff7f50', dark: '#b34a20', shape: 'gt', skill: 0.76 },
  { name: 'PIXEL', color: '#7ed6df', dark: '#3d9aa5', shape: 'rally', skill: 0.68 },
];

export const PHYSICS = {
  offTrackDrag: 0.42, // speed multiplier per second off the asphalt
  wallBounce: 0.45, // speed kept after a wall scrape
  driftGrip: 0.45, // grip multiplier while the handbrake is held
  driftBoost: 1.12, // tiny speed reward for holding a clean drift
  boostPad: 260, // extra speed while on a boost pad
  boostPadLength: 90, // world units of pad along the track
  rubberBand: 40, // world units/s of catch-up per 100 units of gap to the player
  maxRubber: 85,
  countdown: 3.2, // seconds of lights before GO
  finishSlowmo: 1.4,
};

export const PALETTE = {
  hud: '#ffffff',
  hudDim: '#c8d0dc',
  gold: '#ffd32a',
  red: '#ff4757',
  green: '#2ed573',
  panel: 'rgba(8, 12, 24, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
};
