// Ship flight: thrust + drift physics, fuel burn, jumping between systems.
// The ship never stops dead — killing thrust leaves you gliding, so every
// burn is a choice and every approach needs a braking burn.
import { SHIP, JUMP } from './config.js';
import { jumpFuelCost } from './world.js';

export function createShip() {
  return {
    x: 0, y: -320,           // start above the home star, in open space
    vx: 0, vy: 0,
    angle: -Math.PI / 2,     // nose points up
    thrusting: false,
    trail: [],               // engine exhaust particles, visual only
    fuel: 100,
    hull: 100,
    credits: 120,
    ore: 0,
    data: 0,
    relics: 0,
    upgrades: { tank: 0, scanner: 0, thrusters: 0, cargo: 0 },
    beaconShards: 0,
  };
}

export function maxFuel(ship) {
  return SHIP.fuelMax + ship.upgrades.tank * SHIP.tankUpgrade;
}

export function thrustPower(ship) {
  return SHIP.thrust * Math.pow(SHIP.thrustUpgrade, ship.upgrades.thrusters);
}

export function scanRange(ship) {
  return SHIP.scanRange + ship.upgrades.scanner * SHIP.scanRangeUpgrade;
}

export function cargoMultiplier(ship) {
  return 1 + ship.upgrades.cargo * 0.5;
}

// Steer with a thrust vector; the ship's nose eases toward the burn.
export function steerShip(ship, ax, ay, dt) {
  if (ship.fuel <= 0) return;
  const power = thrustPower(ship);
  const len = Math.hypot(ax, ay);
  if (len < 0.01) return;
  const nx = ax / len;
  const ny = ay / len;
  ship.vx += nx * power * dt;
  ship.vy += ny * power * dt;
  const targetAngle = Math.atan2(ny, nx);
  let diff = targetAngle - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  ship.angle += diff * Math.min(1, dt * 8);
  ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnThrust * dt);
  ship.thrusting = true;
  // Exhaust particles trail behind the burn.
  const bx = ship.x - Math.cos(ship.angle) * 16;
  const by = ship.y - Math.sin(ship.angle) * 16;
  ship.trail.push({ x: bx, y: by, vx: -nx * 60 + (Math.random() - 0.5) * 30, vy: -ny * 60 + (Math.random() - 0.5) * 30, life: 0.45, max: 0.45 });
  if (ship.trail.length > 90) ship.trail.shift();
}

export function updateShipMotion(ship, dt) {
  ship.thrusting = false;
  // Gentle drag trims drift; it never fully stops the ship.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft edge: the system fades out past 1400 units, push back gently.
  const r = Math.hypot(ship.x, ship.y);
  if (r > 1400) {
    ship.vx -= (ship.x / r) * 60 * dt;
    ship.vy -= (ship.y / r) * 60 * dt;
  }
  for (const p of ship.trail) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
  }
  ship.trail = ship.trail.filter((p) => p.life > 0);
}

export function canJumpTo(ship, from, to) {
  return ship.fuel >= jumpFuelCost(from, to);
}

export function spendJumpFuel(ship, from, to) {
  ship.fuel = Math.max(0, ship.fuel - jumpFuelCost(from, to));
}

export function refuelCost(ship) {
  const missing = maxFuel(ship) - ship.fuel;
  return Math.ceil(missing / 2);
}
