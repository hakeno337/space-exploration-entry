// Rover surface runs: land on a planet, drive its terrain, drill ore and
// data nodes, dig out relics and Beacon Shards. A small side-view world
// with its own gravity, jumps and hazards — the part of the survey you
// feel in your hands.
import { mulberry32 } from './rng.js';

export const ROVER = {
  speed: 240,
  accel: 900,
  jumpVel: 520,
  gravity: 1400,
  groundY: 560,       // baseline terrain height on screen
};

export function createRoverRun(planet) {
  const rng = mulberry32(planet.terrainSeed);
  // Terrain heightfield: gentle hills, seeded per planet.
  const points = [];
  let h = 0;
  for (let x = 0; x <= 160; x += 1) {
    h += (rng() - 0.5) * 26;
    h = Math.max(-70, Math.min(70, h * 0.92));
    points.push(h);
  }
  // Collectible nodes scattered along the terrain.
  const nodes = [];
  const nodeCount = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < nodeCount; i += 1) {
    const kind = rng() < 0.55 ? 'ore' : (rng() < 0.7 ? 'data' : 'ore');
    nodes.push({
      x: 200 + rng() * 2200,
      kind,
      taken: false,
      bob: rng() * Math.PI * 2,
    });
  }
  if (planet.relic && !planet.relicTaken) {
    nodes.push({ x: 400 + rng() * 1800, kind: planet.beaconShard ? 'beacon' : 'relic', taken: false, bob: 0 });
  }
  // Hazard pools on hostile worlds.
  const hazards = [];
  if (planet.look.hazard === 'lava') {
    for (let i = 0; i < 3; i += 1) {
      hazards.push({ x: 350 + rng() * 1900, w: 120 + rng() * 80 });
    }
  }
  return {
    planet,
    terrain: points,
    nodes,
    hazards,
    x: 120, y: 0, vx: 0, vy: 0,
    onGround: true,
    hull: 100,
    haul: { ore: 0, data: 0, relic: false, beacon: false },
    particles: [],
    width: 2600,
  };
}

export function terrainHeightAt(run, x) {
  const idx = Math.max(0, Math.min(run.terrain.length - 1, Math.floor(x / 16)));
  return ROVER.groundY + run.terrain[idx];
}

export function updateRover(run, input, dt) {
  const accel = ROVER.accel;
  if (input.left) run.vx -= accel * dt;
  if (input.right) run.vx += accel * dt;
  run.vx *= Math.max(0, 1 - 3.2 * dt);
  run.vx = Math.max(-ROVER.speed, Math.min(ROVER.speed, run.vx));
  if (input.jump && run.onGround) {
    run.vy = -ROVER.jumpVel;
    run.onGround = false;
  }
  run.vy += ROVER.gravity * dt;
  run.x += run.vx * dt;
  run.y += run.vy * dt;
  run.x = Math.max(40, Math.min(run.width - 40, run.x));

  const ground = terrainHeightAt(run, run.x) - 14;
  if (run.y >= ground) {
    if (!run.onGround && run.vy > 500) {
      // Hard landing kicks up dust.
      for (let i = 0; i < 8; i += 1) {
        run.particles.push({ x: run.x + (Math.random() - 0.5) * 30, y: ground, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 80, life: 0.5, max: 0.5 });
      }
    }
    run.y = ground;
    run.vy = 0;
    run.onGround = true;
  } else if (run.y < ground - 2) {
    run.onGround = false;
  }

  // Collect nodes on contact.
  for (const node of run.nodes) {
    if (node.taken) continue;
    const ny = terrainHeightAt(run, node.x) - 26;
    const dx = node.x - run.x;
    const dy = ny - run.y;
    if (Math.hypot(dx, dy) < 42) {
      node.taken = true;
      if (node.kind === 'ore') run.haul.ore += 1;
      else if (node.kind === 'data') run.haul.data += 1;
      else if (node.kind === 'relic') run.haul.relic = true;
      else if (node.kind === 'beacon') run.haul.beacon = true;
      for (let i = 0; i < 10; i += 1) {
        run.particles.push({ x: node.x, y: ny, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 140, life: 0.6, max: 0.6 });
      }
    }
  }

  // Hazards burn the hull while the rover sits in them.
  for (const hz of run.hazards) {
    if (run.x > hz.x && run.x < hz.x + hz.w && run.onGround) {
      run.hull = Math.max(0, run.hull - 22 * dt);
    }
  }

  for (const p of run.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt;
  }
  run.particles = run.particles.filter((p) => p.life > 0);
}

export function roverHaul(run) {
  return run.haul;
}
