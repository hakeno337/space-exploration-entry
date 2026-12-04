// World generation: the Ember Reach sector — 12 star systems, 48 named
// planets, fuel stations, anomalies and the three Ancient Beacon shards.
// Everything is seeded, so the same seed always charts the same sector.
import { WORLD_SEED, PLANET_TYPES, PLANET_TYPE_KEYS } from './config.js';
import { mulberry32, pickFrom, rangeInt, shuffleCopy } from './rng.js';
import {
  SYSTEM_NAMES, PLANET_NAMES, STAR_COLORS, ANOMALY_NAMES, RELIC_NAMES,
} from './names.js';

export const PLANETS_PER_SYSTEM = 4;
export const TOTAL_PLANETS = 12 * PLANETS_PER_SYSTEM;

// Sector map positions: a loose spiral so jumps have short and long legs.
const SYSTEM_SPOTS = [
  [640, 330], [420, 210], [860, 200], [240, 380], [1020, 360],
  [520, 480], [820, 520], [180, 560], [1080, 560], [330, 150],
  [960, 118], [640, 620],
];

function makePlanet(rng, systemIndex, slot, name) {
  const type = pickFrom(rng, PLANET_TYPE_KEYS);
  const look = PLANET_TYPES[type];
  const orbitRadius = 260 + slot * 210 + rng() * 60;
  const planet = {
    id: `p${systemIndex}-${slot}`,
    name,
    type,
    look,
    radius: type === 'gas' ? rangeInt(rng, 52, 68) : rangeInt(rng, 26, 44),
    orbitRadius,
    angle: rng() * Math.PI * 2,
    orbitSpeed: (0.02 + rng() * 0.05) * (rng() < 0.5 ? 1 : -1),
    ore: rangeInt(rng, 2, 6),
    data: rangeInt(rng, 1, 3),
    relic: type === 'derelict' ? 1 : (rng() < 0.12 ? 1 : 0),
    anomaly: rng() < 0.22 ? pickFrom(rng, ANOMALY_NAMES) : null,
    scanned: false,
    landed: false,
    oreMined: 0,
    dataMined: 0,
    relicTaken: false,
    beaconShard: false,
    // Surface terrain seed for the rover view.
    terrainSeed: Math.floor(rng() * 1e9),
    craterSeed: Math.floor(rng() * 1e9),
  };
  return planet;
}

export function buildSector() {
  const rng = mulberry32(WORLD_SEED);
  const planetNames = shuffleCopy(rng, PLANET_NAMES);
  const systems = SYSTEM_NAMES.map((name, i) => {
    const planets = [];
    for (let slot = 0; slot < PLANETS_PER_SYSTEM; slot += 1) {
      const planet = makePlanet(rng, i, slot, planetNames[i * PLANETS_PER_SYSTEM + slot]);
      planet.systemName = name;
      planets.push(planet);
    }
    return {
      id: `s${i}`,
      index: i,
      name,
      x: SYSTEM_SPOTS[i][0],
      y: SYSTEM_SPOTS[i][1],
      starColor: pickFrom(rng, STAR_COLORS),
      starRadius: rangeInt(rng, 22, 30),
      // Fuel stations sit on the well-travelled systems.
      station: [0, 2, 5, 7, 10].includes(i),
      planets,
    };
  });

  // The Ancient Beacon chain: three shards on three far-apart worlds.
  const shardHosts = [
    systems[11].planets[1], // Nerys Deep
    systems[3].planets[2],  // Ilyra
    systems[9].planets[0],  // Belmaris
  ];
  shardHosts.forEach((planet) => { planet.beaconShard = true; planet.relic = 1; });

  return { systems, totalPlanets: TOTAL_PLANETS };
}

export function allPlanets(sector) {
  return sector.systems.flatMap((s) => s.planets.map((p) => ({ ...p, system: s })));
}

export function planetPosition(planet, time) {
  const a = planet.angle + planet.orbitSpeed * time;
  return {
    x: Math.cos(a) * planet.orbitRadius,
    y: Math.sin(a) * planet.orbitRadius * 0.82,
  };
}

export function countSurveyed(sector) {
  let scanned = 0;
  let landed = 0;
  for (const system of sector.systems) {
    for (const planet of system.planets) {
      if (planet.scanned) scanned += 1;
      if (planet.landed) landed += 1;
    }
  }
  return { scanned, landed, total: TOTAL_PLANETS, pct: Math.round((scanned / TOTAL_PLANETS) * 100) };
}

export function jumpFuelCost(from, to) {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return Math.max(8, Math.min(34, Math.round(6 + dist * 0.055)));
}

export function relicNameFor(planet) {
  return RELIC_NAMES[Math.abs(planet.terrainSeed) % RELIC_NAMES.length];
}
