// EMBER REACH — tuning, palette and economy for the whole game.
// One place holds every number a designer would tune, so no other file
// hides a magic constant that changes how the game feels.
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD_SEED = 20261204;

// Ship handling: thrust is an acceleration, drift is the point — the ship
// keeps its velocity and only drag trims it, so routes feel like flying.
export const SHIP = {
  thrust: 260,          // px/s^2 at level 1 thrusters
  thrustUpgrade: 1.45,  // multiplier per thruster level
  drag: 0.12,           // per-second velocity damping
  maxSpeed: 420,
  fuelBurnThrust: 5.5,  // fuel per second of full thrust
  fuelMax: 100,
  tankUpgrade: 70,      // extra fuel capacity per tank level
  hullMax: 100,
  scanRange: 260,       // px, level 1 scanner
  scanRangeUpgrade: 140,
  scanTime: 1.1,        // seconds to hold a scan
  landRange: 150,       // px from a planet centre to be allowed to land
};

// Jump fuel between star systems: a real decision, priced by distance.
export const JUMP = {
  baseCost: 6,
  perUnit: 0.055,       // fuel per map pixel of jump distance
  minCost: 8,
  maxCost: 34,
};

// Economy: ore and data sell at stations, relics are the big finds.
export const ECONOMY = {
  orePrice: 12,
  dataPrice: 25,
  relicPrice: 150,
  cargoBonus: 0.5,      // +50% sale price per cargo level
  refuelPrice: 1,       // credits per 2 fuel
  startCredits: 120,
  startFuel: 100,
};

export const UPGRADES = [
  { id: 'tank', name: 'Aux Fuel Tank', desc: '+70 max fuel, longer legs between stations', cost: [180, 320], max: 2 },
  { id: 'scanner', name: 'Deep Scanner', desc: '+140 scan range, reveals yields before landing', cost: [200, 380], max: 2 },
  { id: 'thrusters', name: 'Ion Thrusters', desc: '+45% thrust, less fuel wasted fighting drift', cost: [240, 420], max: 2 },
  { id: 'cargo', name: 'Refined Cargo Racks', desc: '+50% sale price on ore, data and relics', cost: [220, 400], max: 2 },
];

// Deep-space palette: near-black blues, ember orange as the one warm accent,
// pale cyan for scan/UI lines. Nothing here is a default template grey.
export const PALETTE = {
  spaceTop: '#05070f',
  spaceBottom: '#0a1024',
  panel: 'rgba(8, 14, 30, 0.88)',
  panelEdge: '#2a3f66',
  text: '#dfe9f5',
  dim: '#8fa3c0',
  faint: '#5b6d8c',
  ember: '#ff8a3d',
  emberSoft: '#ffb37a',
  cyan: '#6fd6ff',
  green: '#7fe0a8',
  gold: '#ffd166',
  red: '#ff5d6c',
  violet: '#b79cff',
};

// Planet type look: each type reads as a place in one frame — banded gas
// giants, cratered ice, glowing lava cracks, green jungle haze.
export const PLANET_TYPES = {
  lava:     { base: '#3a0d05', bands: ['#ff5a1f', '#c22e08', '#7a1c02'], sky: '#2a0a08', ground: '#4a1408', hazard: 'lava' },
  ice:      { base: '#cfe8f5', bands: ['#9cc8e8', '#e8f4fb', '#7fb2d9'], sky: '#0d1a2e', ground: '#bcd9ea', hazard: null },
  jungle:   { base: '#0d3317', bands: ['#2fae5f', '#176b34', '#8fd14f'], sky: '#0a2412', ground: '#1d5c33', hazard: null },
  desert:   { base: '#c98f3d', bands: ['#e8b25e', '#a86f24', '#f2d18a'], sky: '#241608', ground: '#b57f31', hazard: null },
  ocean:    { base: '#0a3d66', bands: ['#1f7fb8', '#0d5a8a', '#4fb3e8'], sky: '#081826', ground: '#0f5a86', hazard: null },
  gas:      { base: '#b98a4e', bands: ['#e8c184', '#8a5f2a', '#f2ddb0'], sky: '#1a1206', ground: '#8a5f2a', hazard: null },
  barren:   { base: '#6b625a', bands: ['#8a8178', '#4a423c', '#a89e92'], sky: '#141210', ground: '#5c534b', hazard: null },
  derelict: { base: '#2c3242', bands: ['#4a5468', '#1c2029', '#7a8698'], sky: '#0a0c12', ground: '#333a4a', hazard: null },
  crystal:  { base: '#5a2a7a', bands: ['#b79cff', '#7a4ab8', '#e0c8ff'], sky: '#140a24', ground: '#6b3a9e', hazard: null },
  volcanic: { base: '#241014', bands: ['#ff7a3d', '#8a1f1f', '#3d1a1a'], sky: '#200a0c', ground: '#3a1a14', hazard: 'lava' },
  tundra:   { base: '#dfe8ee', bands: ['#a8c4d4', '#f2f7fa', '#7fa3b8'], sky: '#0e1622', ground: '#c2d4de', hazard: null },
  swamp:    { base: '#2a3312', bands: ['#7a8a3d', '#4a5c22', '#a8b85e'], sky: '#12160a', ground: '#3d4a1e', hazard: null },
};

export const PLANET_TYPE_KEYS = Object.keys(PLANET_TYPES);
