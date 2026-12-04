// Names and fiction for the Ember Reach: every system, planet, contract and
// discovery is named, so the log reads like a surveyor's journal, not a
// spreadsheet. All original — no borrowed game fiction.
export const GUILD_NAME = 'Meridian Survey Guild';
export const SECTOR_NAME = 'Ember Reach';
export const SHIP_NAME = 'MSV Wayfarer';
export const BEACON_NAME = 'Ancient Beacon';

// Twelve named star systems, laid out as a survey sector.
export const SYSTEM_NAMES = [
  'Vharra', 'Solenne', 'Keth Minor', 'Ilyra', 'Durnoch', 'Pell’s Gate',
  'Ostran', 'Ysolde', 'Tarnwick', 'Belmaris', 'Korvath', 'Nerys Deep',
];

export const STAR_COLORS = ['#ffd9a0', '#ffb37a', '#cfe4ff', '#ff9d5c', '#ffe9c4', '#a8c8ff'];

// Forty-eight planet names, dealt out in order so every world has a name.
export const PLANET_NAMES = [
  'Ashenmar', 'Glimmerdeep', 'Thessaly', 'Cinderfall', 'Brinehaven', 'Hollowmere',
  'Vex Hollow', 'Saltspire', 'Morrowsong', 'Kell’s Rest', 'Duskwatch', 'Ironveil',
  'Pale Choir', 'Rustfield', 'Sable Coast', 'Threnody', 'Violet March', 'Gallowglass',
  'Emberline', 'Frostbite', 'Tidecaller', 'Stormwatch', 'Quiet Harbor', 'Nightglass',
  'Sunspire', 'Mossback', 'Wreck of the Halcyon', 'Penumbra', 'Long Night', 'Copperfield',
  'Blue Hour', 'Siltwater', 'Glasshouse', 'Red Watch', 'Stormbreak', 'Lantern Bay',
  'Dead Reckoning', 'Hearthside', 'Winter’s Teeth', 'The Anvil', 'Salt and Smoke', 'Lowtide',
  'First Light', 'The Widow', 'Copper Moon', 'Stillwater', 'The Gullet', 'Far Harbor',
];

export const ANOMALY_NAMES = [
  'Whisper Signal', 'Frozen Choir', 'Glass Monolith', 'Singing Stones',
  'Derelict Ark', 'Time Capsule', 'Gravity Well', 'Starlight Reef',
];

export const RELIC_NAMES = [
  'Beacon Shard', 'Star Chart Tablet', 'Hollow Idol', 'Void Compass',
  'First Cartographer’s Astrolabe', 'Ember Crown Fragment',
];

// Guild contracts: named jobs with payouts. Completing one changes what you
// can afford next, so the board is part of the route, not decoration.
export const CONTRACT_DEFS = [
  { id: 'c1', name: 'Chart the Outer Rim', giver: 'Guildmaster Odo', desc: 'Survey 6 planets in the outer systems (Korvath, Nerys Deep, Tarnwick).', goal: { kind: 'surveyOuter', need: 6 }, pay: 320 },
  { id: 'c2', name: 'Ore for the Foundry', giver: 'Foundrymaster Ila', desc: 'Deliver 12 units of ore to any fuel station.', goal: { kind: 'ore', need: 12 }, pay: 260 },
  { id: 'c3', name: 'Ice Worlds Census', giver: 'Archivist Fen', desc: 'Scan 4 ice or tundra worlds.', goal: { kind: 'scanType', types: ['ice', 'tundra'], need: 4 }, pay: 280 },
  { id: 'c4', name: 'Relic Recovery', giver: 'Curator Venn', desc: 'Recover 2 relics from derelict sites.', goal: { kind: 'relic', need: 2 }, pay: 450 },
  { id: 'c5', name: 'Anomaly Hunt', giver: 'Dr. Marlowe', desc: 'Log 3 anomalies on your discovery log.', goal: { kind: 'anomaly', need: 3 }, pay: 380 },
  { id: 'c6', name: 'Ocean Worlds Survey', giver: 'Hydrographer Senn', desc: 'Land on 2 ocean worlds and bring back data.', goal: { kind: 'landType', types: ['ocean'], need: 2 }, pay: 300 },
  { id: 'c7', name: 'Full Sector Chart', giver: 'Guildmaster Odo', desc: 'Reach 50% survey of the Ember Reach.', goal: { kind: 'surveyPct', need: 50 }, pay: 500 },
  { id: 'c8', name: 'Beacon Seeker', giver: 'The Old Cartographer', desc: 'Recover the first Beacon Shard.', goal: { kind: 'beacon', need: 1 }, pay: 600 },
];

// Flavour lines for the discovery log, keyed by what was found. Enough
// variants per kind that a busy log never repeats itself in one frame.
export const DISCOVERY_LINES = {
  ore: [
    'Veins of raw ore glint under the rover lamps — worth hauling home.',
    'The drill bites clean. This seam runs deep and rich.',
    'The seam runs straight as a plumb line — easy digging, good ore.',
    'Rust-red strata, heavy with metal. The hold will ride lower tonight.',
  ],
  data: [
    'Old survey beacons still ping here. Their data is intact.',
    'A weather station, long dead, gives up its archive.',
    'A crashed probe, older than the Guild, still guards its memory core.',
    'Signal ghosts in the static resolve into clean, saleable charts.',
  ],
  relic: [
    'Something older than the Guild lies half-buried in the dust.',
    'It hums when touched. Nobody on the ship wants to hold it long.',
    'The dig team goes quiet when the shape clears. Then the cheering starts.',
    'Whatever built this was not in a hurry — and neither are we, lifting it out.',
  ],
  anomaly: [
    'Instruments disagree about what is in front of us. Logging it anyway.',
    'The readings make no sense, which is exactly why they matter.',
    'Every sensor reports a different sky. The log keeps all four versions.',
    'It should not be there. It is there. That is the whole report.',
  ],
  beacon: [
    'A shard of the Ancient Beacon. It is warm, and it knows the way home.',
    'The shard slots into the chart like it was always meant to be there.',
    'Three shards, one chart. The Beacon remembers being whole.',
  ],
  planet: [
    'First boots on this world. The Guild flag goes up.',
    'New world, new name on the chart. That never gets old.',
    'The landing struts settle into dust no one has ever disturbed.',
    'Another horizon nobody in the Guild has seen before today.',
    'The chart takes one more world. The surveyor takes a moment.',
  ],
};

// The last line served per kind, so a busy log never repeats itself
// back-to-back — two finds of the same kind always read differently.
const lastLineIndex = {};

export function discoveryLine(kind, rng) {
  const lines = DISCOVERY_LINES[kind] || DISCOVERY_LINES.planet;
  let idx = Math.floor(rng() * lines.length);
  if (lines.length > 1 && idx === lastLineIndex[kind]) {
    idx = (idx + 1) % lines.length;
  }
  lastLineIndex[kind] = idx;
  return lines[idx];
}
