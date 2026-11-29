// Bengkel Gravitasi — tuning, part catalogue and challenge definitions.
// One place for every number the game balances on, so the physics, the
// objects and the HUD never disagree about what a part is.
export const CONFIG = {
  title: 'Bengkel Gravitasi',
  subtitle: 'Sandbox Fisika 3D',
  gravity: -13.5,
  gravityMin: -30,
  gravityMax: 0,
  timeStep: 1 / 120,
  solverIterations: 20,
  sleepSpeedSq: 0.02,
  sleepAngSpeedSq: 0.02,
  sleepFrames: 45,
  // Playfield: two slabs with a 6 m canyon between them (the bridge gap).
  // Left slab x in [-13, -2], right slab x in [4, 17]; both tops at y = 0.6.
  slabs: [
    { x: -7.5, z: 0, w: 11, d: 18, h: 0.6, top: 0.6 },
    { x: 10.5, z: 0, w: 13, d: 18, h: 0.6, top: 0.6 },
  ],
  canyon: { x0: -2, x1: 4, z0: -9, z1: 9 },
  bounds: { x: 19, z: 14 },
  maxBodies: 220,
  cannon: {
    pos: { x: -11.5, y: 1.6, z: 0 },
    aimYaw: 0,
    aimPitch: 0.32,
    powerMin: 10,
    powerMax: 34,
    power: 22,
    shotsPerChallenge: 3,
  },
  tower: { x: 8, z: 0 }, // where the runtuh challenge builds its tower
  slowMo: 0.35,
  camera: {
    startPos: { x: 13, y: 9, z: 15 },
    startTarget: { x: -1, y: 2, z: 0 },
  },
};

// Parts the toolbar can spawn. size is full extents in metres; mass in kg;
// restitution 0..1 (bounciness), friction 0..1.
export const PARTS = {
  kayu: {
    id: 'kayu',
    name: 'Balok Kayu',
    shape: 'box',
    size: [1.2, 1.2, 1.2],
    mass: 2,
    restitution: 0.12,
    friction: 0.65,
    color: 0xb07a3f,
    rough: 0.85,
    metal: 0.0,
    key: '1',
  },
  papan: {
    id: 'papan',
    name: 'Papan',
    shape: 'box',
    size: [3.2, 0.24, 1.0],
    mass: 3,
    restitution: 0.1,
    friction: 0.7,
    color: 0xd9a860,
    rough: 0.8,
    metal: 0.0,
    key: '2',
  },
  baja: {
    id: 'baja',
    name: 'Balok Baja',
    shape: 'box',
    size: [1.2, 1.2, 1.2],
    mass: 9,
    restitution: 0.05,
    friction: 0.35,
    color: 0x8a94a6,
    rough: 0.35,
    metal: 0.85,
    key: '3',
  },
  batu: {
    id: 'batu',
    name: 'Balok Batu',
    shape: 'box',
    size: [1.8, 1.0, 1.2],
    mass: 11,
    restitution: 0.04,
    friction: 0.8,
    color: 0x9a938a,
    rough: 0.95,
    metal: 0.0,
    key: '4',
  },
  bola: {
    id: 'bola',
    name: 'Bola Besi',
    shape: 'sphere',
    size: [1.0],
    mass: 6,
    restitution: 0.55,
    friction: 0.3,
    color: 0x3d4450,
    rough: 0.3,
    metal: 0.9,
    key: '5',
  },
};

export const PART_ORDER = ['kayu', 'papan', 'baja', 'batu', 'bola'];

// Challenges: a goal beyond free play, each with a win test the HUD shows.
export const CHALLENGES = {
  bebas: {
    id: 'bebas',
    name: 'Sandbox Bebas',
    blurb: 'Bangun apa saja. Tidak ada yang menang atau kalah — fisika yang bicara.',
  },
  runtuh: {
    id: 'runtuh',
    name: 'Runtuhkan Menara',
    blurb: 'Tembak menara kayu itu dengan meriam. Jatuhkan 10 balok dalam 3 tembakan.',
    shots: 3,
    targetFallen: 10,
  },
  jembatan: {
    id: 'jembatan',
    name: 'Uji Jembatan',
    blurb: 'Bangun jembatan di atas jurang, lalu gulirkan bola besi sampai ke seberang.',
  },
  menara: {
    id: 'menara',
    name: 'Menara Tertinggi',
    blurb: 'Tumpuk balok setinggi mungkin dalam 90 detik. Menara harus tetap berdiri.',
    timeLimit: 90,
    targetHeight: 6,
  },
};

export const CHALLENGE_ORDER = ['bebas', 'runtuh', 'jembatan', 'menara'];
