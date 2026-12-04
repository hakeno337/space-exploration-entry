// Screenshot scenes behind ?shot=cover|map|surface|contracts. Each stages a
// real played state — actual scans, landings and log entries made through the
// game's own functions — so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { planetPosition } from './world.js';
import { finishScan, markLanded, bankHaul, acceptContract, addLogEntry } from './scan.js';
import { createRoverRun, updateRover } from './rover.js';
import { mulberry32 } from './rng.js';

const SHOT_TIME = 40;

function playAhead(game, systemIndex) {
  const sector = game.sector;
  const sys = sector.systems[systemIndex];
  game.currentSystem = sys;
  // Survey a few worlds through the real scan path.
  const rng = mulberry32(7);
  for (const p of sys.planets.slice(0, 3)) {
    finishScan(game.survey, sector, p, rng);
  }
  // Land on the first world and haul back ore + data through the rover.
  const landed = sys.planets[0];
  markLanded(game.survey, sector, landed, rng);
  bankHaul(game.survey, sector, game.ship, landed, { ore: 4, data: 2, relic: false, beacon: false }, rng);
  acceptContract(game.survey, 'c1');
  acceptContract(game.survey, 'c3');
  acceptContract(game.survey, 'c5');
  addLogEntry(game.survey, 'Survey begins — Vharra', 'The Wayfarer leaves dock. Twelve systems, forty-eight worlds, one old beacon to find.');
  game.ship.credits = 486;
  game.ship.fuel = 78;
  game.ship.ore = 4;
  game.ship.data = 2;
}

/** Park the ship near a planet with a little drift, so the cover reads as flight. */
function parkNearPlanet(game, planet) {
  const pos = planetPosition(planet, SHOT_TIME);
  game.ship.x = pos.x - planet.radius - 130;
  game.ship.y = pos.y - 60;
  game.ship.vx = 55;
  game.ship.vy = 18;
  game.ship.angle = Math.atan2(18, 55);
  game.ship.thrusting = true;
  for (let i = 0; i < 14; i += 1) {
    game.ship.trail.push({
      x: game.ship.x - Math.cos(game.ship.angle) * (16 + i * 6),
      y: game.ship.y - Math.sin(game.ship.angle) * (16 + i * 6),
      vx: -40, vy: -12, life: 0.45 - i * 0.02, max: 0.45,
    });
  }
}

/**
 * Set the game to the named scene and return. main.js freezes the clock at
 * SHOT_TIME right after, so planet positions match this staging.
 */
export function stageShot(name, game) {
  game.time = SHOT_TIME;
  if (name === 'map') {
    playAhead(game, 0);
    game.screen = 'map';
    return;
  }
  if (name === 'surface') {
    playAhead(game, 0);
    const planet = game.currentSystem.planets[1];
    markLanded(game.survey, game.sector, planet, mulberry32(planet.terrainSeed));
    const run = createRoverRun(planet);
    run.x = 900;
    run.y = 546;
    // Drive the rover forward a little so dust and a collected node show.
    for (let i = 0; i < 40; i += 1) updateRover(run, { left: false, right: true, jump: false }, 1 / 60);
    run.haul.ore = 2;
    run.haul.data = 1;
    game.roverRun = run;
    game.screen = 'surface';
    return;
  }
  if (name === 'contracts') {
    playAhead(game, 2);
    game.screen = 'fly';
    game.panel = 'contracts';
    const planet = game.currentSystem.planets[1];
    parkNearPlanet(game, planet);
    game.selectedPlanet = planet;
    return;
  }
  // cover (default): flight near a surveyed world, log open, HUD full.
  // Park three-quarters of the way from the star to the nearest planet, so
  // the star glows in frame and the planet sits big near the ship.
  playAhead(game, 0);
  game.screen = 'fly';
  game.panel = 'log';
  const coverPlanet = game.currentSystem.planets[0];
  const coverPos = planetPosition(coverPlanet, SHOT_TIME);
  game.ship.x = coverPos.x * 0.72;
  game.ship.y = coverPos.y * 0.72;
  game.ship.vx = coverPos.x * 0.12;
  game.ship.vy = coverPos.y * 0.12;
  game.ship.angle = Math.atan2(coverPos.y, coverPos.x);
  game.ship.thrusting = true;
  for (let i = 0; i < 14; i += 1) {
    game.ship.trail.push({
      x: game.ship.x - Math.cos(game.ship.angle) * (16 + i * 6),
      y: game.ship.y - Math.sin(game.ship.angle) * (16 + i * 6),
      vx: -40, vy: -12, life: 0.45 - i * 0.02, max: 0.45,
    });
  }
  game.selectedPlanet = coverPlanet;
}
