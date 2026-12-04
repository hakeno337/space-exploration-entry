// EMBER REACH — entry point. Boots the canvas, runs the loop, owns the
// screen state (title / map / fly / surface / debrief) and dispatches every
// button and key to the system that handles it.
import { VIEW_W, VIEW_H, UPGRADES, SHIP, ECONOMY } from './config.js';
import { SECTOR_NAME } from './names.js';
import { buildSector, planetPosition, countSurveyed } from './world.js';
import { createShip, steerShip, updateShipMotion, maxFuel, canJumpTo, spendJumpFuel, refuelCost, scanRange } from './ship.js';
import {
  createSurveyState, finishScan, markLanded, bankHaul, acceptContract,
  collectContractPay, sellHold, beaconComplete, showToast, addLogEntry,
} from './scan.js';
import { createRoverRun, updateRover, roverHaul, terrainHeightAt } from './rover.js';
import { renderGame, addShake } from './render.js';
import { createInput, attachInputListeners, keyDown, keyPressed, clickAction, endFrameInput } from './input.js';
import { mulberry32 } from './rng.js';
import {
  ensureAudio, playScanPing, playDiscovery, playPickup, playJump, playLand,
  playClick, playError, playCoin, startThrustHum, stopThrustHum,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

function buildBackground() {
  const rng = mulberry32(99);
  const colors = ['#ffffff', '#cfe4ff', '#ffd9a0', '#ffb37a', '#b79cff'];
  const layers = [0.25, 0.55, 1].map((parallax, li) => ({
    parallax,
    points: Array.from({ length: 90 + li * 60 }, () => ({
      x: rng() * VIEW_W, y: rng() * VIEW_H,
      size: li === 2 ? 2 : 1,
      alpha: 0.35 + rng() * 0.6,
      color: colors[Math.floor(rng() * colors.length)],
      twinkle: 0.5 + rng() * 2, phase: rng() * Math.PI * 2,
    })),
  }));
  const nebulae = [
    { x: 200, y: 140, r: 320, color: 'rgba(80, 60, 160, 0.20)' },
    { x: 1050, y: 560, r: 380, color: 'rgba(200, 90, 40, 0.14)' },
    { x: 700, y: 620, r: 300, color: 'rgba(40, 120, 160, 0.16)' },
    { x: 1150, y: 120, r: 260, color: 'rgba(160, 60, 120, 0.14)' },
  ];
  return { layers, nebulae };
}

function newGame() {
  const sector = buildSector();
  const ship = createShip();
  const survey = createSurveyState(sector);
  return {
    screen: 'title',
    panel: null,
    sector,
    sectorName: SECTOR_NAME,
    shipName: 'MSV Wayfarer',
    ship,
    survey,
    upgradeDefs: UPGRADES,
    currentSystem: sector.systems[0],
    selectedPlanet: null,
    nearestPlanet: null,
    roverRun: null,
    stars: buildBackground(),
    time: 0,
    realDt: 0,
    shake: 0,
    shakeT: 0,
    fps: 0,
    refuelCost: 0,
    debriefShown: false,
  };
}

const game = newGame();
const input = createInput();
attachInputListeners(input, canvas);
window.__game = game;

function nearestPlanetToShip() {
  let best = null;
  let bestD = Infinity;
  for (const p of game.currentSystem.planets) {
    const pos = planetPosition(p, game.time);
    const d = Math.hypot(pos.x - game.ship.x, pos.y - game.ship.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { planet: best, dist: bestD };
}

function tryScan() {
  const { planet, dist } = nearestPlanetToShip();
  if (!planet || planet.scanned) return;
  if (dist > scanRange(game.ship) + planet.radius) {
    showToast(game.survey, 'Too far to scan — close in first.', game.time);
    playError();
    return;
  }
  game.survey.scanTarget = planet;
  game.survey.scanProgress = 0;
  playScanPing();
}

function tryLand() {
  const { planet, dist } = nearestPlanetToShip();
  if (!planet) return;
  if (dist > 150 + planet.radius) {
    showToast(game.survey, 'Too far to land — close in first.', game.time);
    playError();
    return;
  }
  game.selectedPlanet = planet;
  game.roverRun = createRoverRun(planet);
  game.roverRun.y = terrainHeightAt(game.roverRun, game.roverRun.x) - 14;
  game.screen = 'surface';
  game.panel = null;
  markLanded(game.survey, game.sector, planet, mulberry32(planet.terrainSeed));
  playLand();
  addShake(game, 0.45);
}

function returnToOrbit() {
  const run = game.roverRun;
  if (!run) return;
  const haul = roverHaul(run);
  const planet = run.planet;
  if (haul.ore > 0 || haul.data > 0 || haul.relic || haul.beacon) {
    bankHaul(game.survey, game.sector, game.ship, planet, haul, mulberry32(planet.terrainSeed));
    if (haul.relic || haul.beacon) playDiscovery();
    else playPickup();
  }
  // Ship waits where the planet is now.
  const pos = planetPosition(planet, game.time);
  game.ship.x = pos.x + planet.radius + 60;
  game.ship.y = pos.y;
  game.ship.vx = 0; game.ship.vy = 0;
  game.roverRun = null;
  game.screen = 'fly';
  if (beaconComplete(game.ship) && !game.debriefShown) {
    game.debriefShown = true;
    game.screen = 'debrief';
    playDiscovery();
  }
}

function jumpToSystem(system) {
  if (system === game.currentSystem) return;
  if (!canJumpTo(game.ship, game.currentSystem, system)) {
    showToast(game.survey, 'Not enough fuel for that jump — refuel at a station.', game.time);
    playError();
    return;
  }
  spendJumpFuel(game.ship, game.currentSystem, system);
  game.currentSystem = system;
  game.ship.x = 0; game.ship.y = -320; game.ship.vx = 0; game.ship.vy = 0;
  game.selectedPlanet = null;
  game.screen = 'fly';
  playJump();
  addShake(game, 0.3);
  showToast(game.survey, `Jumped to ${system.name}${system.station ? ' — fuel station here.' : '.'}`, game.time);
}

function buyUpgrade(id) {
  const def = UPGRADES.find((u) => u.id === id);
  const level = game.ship.upgrades[id];
  if (!def || level >= def.max) return;
  const cost = def.cost[level];
  if (game.ship.credits < cost) { playError(); return; }
  game.ship.credits -= cost;
  game.ship.upgrades[id] += 1;
  playCoin();
  showToast(game.survey, `${def.name} installed — level ${level + 1}.`, game.time);
}

function dispatchAction(action) {
  if (!action) return;
  ensureAudio();
  switch (action.type) {
    case 'startGame':
      game.screen = 'fly';
      playClick();
      addLogEntry(game.survey, 'Survey begins — Vharra', 'The Wayfarer leaves dock. Twelve systems, forty-eight worlds, one old beacon to find.');
      break;
    case 'toFly': game.screen = 'fly'; game.panel = null; playClick(); break;
    case 'jumpTo': {
      const sys = game.sector.systems.find((s) => s.id === action.id);
      if (sys) jumpToSystem(sys);
      break;
    }
    case 'selectPlanet': {
      const p = game.currentSystem.planets.find((x) => x.id === action.id);
      if (p) { game.selectedPlanet = p; game.panel = 'planet'; playClick(); }
      break;
    }
    case 'scanPlanet': {
      const p = game.selectedPlanet || nearestPlanetToShip().planet;
      if (p && !p.scanned) {
        game.selectedPlanet = p;
        game.survey.scanTarget = p;
        game.survey.scanProgress = 0;
        playScanPing();
      }
      break;
    }
    case 'landPlanet': tryLand(); break;
    case 'returnOrbit': returnToOrbit(); break;
    case 'closePanel': game.panel = null; game.selectedPlanet = null; playClick(); break;
    case 'acceptContract': acceptContract(game.survey, action.id); playClick(); break;
    case 'collectContract': {
      const paid = collectContractPay(game.survey, game.ship, action.id);
      if (paid > 0) { playCoin(); showToast(game.survey, `Contract paid: ${paid} credits.`, game.time); }
      break;
    }
    case 'buyUpgrade': buyUpgrade(action.id); break;
    case 'refuel': {
      const cost = refuelCost(game.ship);
      if (game.ship.credits >= cost && game.ship.fuel < maxFuel(game.ship)) {
        game.ship.credits -= cost;
        game.ship.fuel = maxFuel(game.ship);
        playCoin();
        showToast(game.survey, 'Tanks full.', game.time);
      }
      break;
    }
    case 'sellHold': {
      const earned = sellHold(game.ship);
      if (earned > 0) { playCoin(); showToast(game.survey, `Hold sold for ${earned} credits.`, game.time); }
      break;
    }
    case 'closeDebrief': game.screen = 'fly'; break;
    default: break;
  }
}

function handleKeys(dt) {
  if (keyPressed(input, 'Enter') && game.screen === 'title') dispatchAction({ type: 'startGame' });
  if (keyPressed(input, 'KeyM') && game.screen !== 'title' && game.screen !== 'debrief') {
    game.screen = game.screen === 'map' ? 'fly' : 'map';
    game.panel = null;
    playClick();
  }
  if (keyPressed(input, 'KeyC') && game.screen !== 'title' && game.screen !== 'debrief') {
    game.panel = game.panel === 'contracts' ? null : 'contracts';
    playClick();
  }
  if (keyPressed(input, 'KeyB') && game.screen !== 'title' && game.screen !== 'debrief') {
    game.panel = game.panel === 'shop' ? null : 'shop';
    playClick();
  }
  if (keyPressed(input, 'KeyJ') && game.screen !== 'title' && game.screen !== 'debrief') {
    game.panel = game.panel === 'log' ? null : 'log';
    playClick();
  }
  if (keyPressed(input, 'Escape')) { game.panel = null; game.selectedPlanet = null; }
  if (game.screen === 'fly') {
    if (keyPressed(input, 'KeyE')) tryScan();
    if (keyPressed(input, 'KeyL')) tryLand();
  }
  if (game.screen === 'surface' && keyPressed(input, 'KeyX')) returnToOrbit();
}

function updateFly(dt) {
  const ship = game.ship;
  let ax = 0, ay = 0;
  if (keyDown(input, 'KeyW') || keyDown(input, 'ArrowUp')) ay -= 1;
  if (keyDown(input, 'KeyS') || keyDown(input, 'ArrowDown')) ay += 1;
  if (keyDown(input, 'KeyA') || keyDown(input, 'ArrowLeft')) ax -= 1;
  if (keyDown(input, 'KeyD') || keyDown(input, 'ArrowRight')) ax += 1;
  // Click-to-set-course: thrust toward the clicked point.
  if (input.mouseDown && game.panel === null) {
    const wx = ship.x + (input.mouseX - VIEW_W / 2);
    const wy = ship.y + (input.mouseY - VIEW_H / 2);
    const dx = wx - ship.x, dy = wy - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 40) { ax = dx / d; ay = dy / d; }
  }
  if (ax !== 0 || ay !== 0) {
    steerShip(ship, ax, ay, dt);
    startThrustHum();
  } else {
    stopThrustHum();
  }
  updateShipMotion(ship, dt);

  // Scan channel: hold it near the target until the ring closes.
  if (game.survey.scanTarget) {
    const p = game.survey.scanTarget;
    const pos = planetPosition(p, game.time);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    if (d > scanRange(ship) + p.radius + 60) {
      game.survey.scanTarget = null;
      game.survey.scanProgress = 0;
      showToast(game.survey, 'Scan broken — out of range.', game.time);
    } else {
      game.survey.scanProgress += dt / SHIP.scanTime;
      if (game.survey.scanProgress >= 1) {
        const done = finishScan(game.survey, game.sector, p, mulberry32(p.terrainSeed), game.ship);
        game.survey.scanTarget = null;
        game.survey.scanProgress = 0;
        if (done) {
          playDiscovery();
          addShake(game, 0.2);
          showToast(game.survey, `${p.name} surveyed — ${p.anomaly ? `anomaly: ${p.anomaly}` : `${p.type} world`}.`, game.time);
        }
      }
    }
  }
}

function updateSurface(dt) {
  const run = game.roverRun;
  if (!run) return;
  const roverInput = {
    left: keyDown(input, 'KeyA') || keyDown(input, 'ArrowLeft'),
    right: keyDown(input, 'KeyD') || keyDown(input, 'ArrowRight'),
    jump: keyPressed(input, 'Space') || keyPressed(input, 'KeyW') || keyPressed(input, 'ArrowUp'),
  };
  const before = run.haul.ore + run.haul.data + (run.haul.relic ? 1 : 0) + (run.haul.beacon ? 1 : 0);
  updateRover(run, roverInput, dt);
  const after = run.haul.ore + run.haul.data + (run.haul.relic ? 1 : 0) + (run.haul.beacon ? 1 : 0);
  if (after > before) playPickup();
  if (run.hull <= 0) {
    showToast(game.survey, 'Rover hull critical — emergency return to orbit.', game.time);
    returnToOrbit();
  }
}

let last = performance.now();
let fpsFrames = 0;
let fpsTime = 0;

function frame(now) {
  if (shot) {
    // Screenshot mode: the staged scene (see shots.js) is frozen — render
    // it exactly as staged instead of playing it forward.
    renderGame(ctx, game, input);
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.realDt = dt;
  game.time += dt;
  fpsFrames += 1;
  fpsTime += dt;
  if (fpsTime >= 1) {
    game.fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
  }
  game.refuelCost = refuelCost(game.ship);

  handleKeys(dt);
  if (game.screen === 'fly') updateFly(dt);
  else if (game.screen === 'surface') updateSurface(dt);
  stopThrustHumOnIdle();

  // Buttons are registered by renderGame above, so clicks resolve against
  // this frame's layout — dispatching before the render would see an
  // empty registry and swallow every click.
  renderGame(ctx, game, input);
  const action = clickAction(input);
  if (action) dispatchAction(action);

  endFrameInput(input);
  requestAnimationFrame(frame);
}

let humIdle = 0;
function stopThrustHumOnIdle() {
  // Hum stops when no thrust key is held; steerShip starts it.
  if (game.screen !== 'fly') stopThrustHum();
}

requestAnimationFrame(frame);

// Screenshot scenes: ?shot=cover|map|surface|contracts stages a real played
// state (see shots.js) so the cover shows the game at its best in one frame.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot, game);
  // Freeze the loop's clock for deterministic shots.
  game.time = 40;
}
