// Scanning, landing and the discovery log: what the surveyor found, in
// words, and the guild contracts that pay for it.
import { SHIP, ECONOMY } from './config.js';
import { CONTRACT_DEFS, discoveryLine } from './names.js';
import { countSurveyed, relicNameFor } from './world.js';
import { mulberry32 } from './rng.js';
import { cargoMultiplier } from './ship.js';

export function createSurveyState(sector) {
  return {
    log: [],                 // {title, text, time} newest first
    contracts: CONTRACT_DEFS.map((c) => ({ ...c, goal: { ...c.goal }, accepted: false, done: false, paid: false })),
    stats: { scanned: 0, landed: 0, oreMined: 0, relicsFound: 0, anomaliesLogged: 0, outerSurveyed: 0 },
    scanTarget: null,        // planet currently being scanned
    scanProgress: 0,         // 0..1 while a scan is held
    toast: null,             // short banner text + expiry
    toastUntil: 0,
  };
}

export function addLogEntry(survey, title, text) {
  survey.log.unshift({ title, text, time: Date.now() });
  if (survey.log.length > 40) survey.log.length = 40;
}

export function showToast(survey, text, now) {
  survey.toast = text;
  survey.toastUntil = now + 3.2;
}

function logDiscovery(survey, planet, kind, rng) {
  const title = kind === 'beacon' ? `Beacon Shard — ${planet.name}`
    : kind === 'relic' ? `${relicNameFor(planet)} — ${planet.name}`
    : kind === 'anomaly' ? `${planet.anomaly} — ${planet.name}`
    : `${planet.name} surveyed`;
  addLogEntry(survey, title, discoveryLine(kind, rng));
}

// A scan reveals a planet's yields and logs anomalies. It takes a held
// channel, so scanning in the open is a small risk-free commitment.
export function finishScan(survey, sector, planet, rng) {
  if (planet.scanned) return false;
  planet.scanned = true;
  survey.stats.scanned += 1;
  if (planet.anomaly) {
    survey.stats.anomaliesLogged += 1;
    logDiscovery(survey, planet, 'anomaly', rng);
  } else {
    logDiscovery(survey, planet, 'planet', rng);
  }
  if (['Korvath', 'Nerys Deep', 'Tarnwick'].includes(planet.systemName)) {
    survey.stats.outerSurveyed += 1;
  }
  checkContracts(survey, sector);
  return true;
}

// Landing marks the world visited and banks its first data cache.
export function markLanded(survey, sector, planet, rng) {
  if (!planet.landed) {
    planet.landed = true;
    survey.stats.landed += 1;
    addLogEntry(survey, `First landing — ${planet.name}`, discoveryLine('planet', rng));
  }
  checkContracts(survey, sector);
}

// Rover haul: ore, data and relics come aboard when the rover docks.
export function bankHaul(survey, sector, ship, planet, haul, rng) {
  if (haul.ore > 0) {
    ship.ore += haul.ore;
    planet.oreMined += haul.ore;
    survey.stats.oreMined += haul.ore;
    addLogEntry(survey, `Ore hauled — ${planet.name}`, `${haul.ore} units of raw ore stowed in the hold.`);
  }
  if (haul.data > 0) {
    ship.data += haul.data;
    addLogEntry(survey, `Data recovered — ${planet.name}`, discoveryLine('data', rng));
  }
  if (haul.relic) {
    ship.relics += 1;
    planet.relicTaken = true;
    survey.stats.relicsFound += 1;
    addLogEntry(survey, `${relicNameFor(planet)} — ${planet.name}`, discoveryLine('relic', rng));
  }
  if (haul.beacon) {
    ship.beaconShards += 1;
    addLogEntry(survey, `Beacon Shard ${ship.beaconShards} of 3 — ${planet.name}`, discoveryLine('beacon', rng));
  }
  checkContracts(survey, sector, ship);
}

export function acceptContract(survey, id) {
  const c = survey.contracts.find((x) => x.id === id);
  if (c && !c.accepted) c.accepted = true;
}

export function checkContracts(survey, sector, ship) {
  const s = countSurveyed(sector);
  for (const c of survey.contracts) {
    if (!c.accepted || c.done) continue;
    const g = c.goal;
    let met = false;
    if (g.kind === 'surveyOuter') met = survey.stats.outerSurveyed >= g.need;
    else if (g.kind === 'ore') met = survey.stats.oreMined >= g.need;
    else if (g.kind === 'scanType') met = countScannedOfTypes(sector, g.types) >= g.need;
    else if (g.kind === 'relic') met = survey.stats.relicsFound >= g.need;
    else if (g.kind === 'anomaly') met = survey.stats.anomaliesLogged >= g.need;
    else if (g.kind === 'landType') met = countLandedOfTypes(sector, g.types) >= g.need;
    else if (g.kind === 'surveyPct') met = s.pct >= g.need;
    else if (g.kind === 'beacon') met = (ship ? ship.beaconShards : 0) >= g.need;
    if (met) {
      c.done = true;
      addLogEntry(survey, `Contract complete — ${c.name}`, `The Guild owes ${c.pay} credits. Collect it from the board.`);
    }
  }
}

function countScannedOfTypes(sector, types) {
  let n = 0;
  for (const sys of sector.systems) for (const p of sys.planets) if (p.scanned && types.includes(p.type)) n += 1;
  return n;
}

function countLandedOfTypes(sector, types) {
  let n = 0;
  for (const sys of sector.systems) for (const p of sys.planets) if (p.landed && types.includes(p.type)) n += 1;
  return n;
}

export function collectContractPay(survey, ship, id) {
  const c = survey.contracts.find((x) => x.id === id);
  if (c && c.done && !c.paid) {
    c.paid = true;
    ship.credits += c.pay;
    return c.pay;
  }
  return 0;
}

// Sell everything in the hold at a station. Returns credits earned.
export function sellHold(ship) {
  const mult = cargoMultiplier(ship);
  const earned = Math.round((ship.ore * ECONOMY.orePrice + ship.data * ECONOMY.dataPrice + ship.relics * ECONOMY.relicPrice) * mult);
  ship.ore = 0; ship.data = 0; ship.relics = 0;
  ship.credits += earned;
  return earned;
}

export function beaconComplete(ship) {
  return ship.beaconShards >= 3;
}

export function makeRngFor(planet) {
  return mulberry32(planet.terrainSeed);
}
