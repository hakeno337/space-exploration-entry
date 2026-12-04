// Rendering: every pixel of EMBER REACH — parallax starfields, nebulae,
// banded planets, the ship, the HUD and all panels. Canvas 2D only, no
// images, so the whole look is code and always ships offline.
import { VIEW_W, VIEW_H, PALETTE, PLANET_TYPES } from './config.js';
import { planetPosition, countSurveyed, jumpFuelCost } from './world.js';
import { maxFuel, scanRange } from './ship.js';
import { contractProgress } from './scan.js';
import { mulberry32 } from './rng.js';
import { registerButton } from './input.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || 600} ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    text(ctx, title, x + 16, y + 20, 15, PALETTE.cyan, 'left', 700);
    ctx.strokeStyle = 'rgba(111, 214, 255, 0.25)';
    ctx.beginPath(); ctx.moveTo(x + 16, y + 36); ctx.lineTo(x + w - 16, y + 36); ctx.stroke();
  }
}

function drawButton(ctx, input, x, y, w, h, label, action, opts) {
  const o = opts || {};
  const hover = input.mouseX >= x && input.mouseX <= x + w && input.mouseY >= y && input.mouseY <= y + h;
  ctx.fillStyle = o.disabled ? 'rgba(60, 70, 90, 0.5)' : (hover ? '#1d3355' : '#12233d');
  rr(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = o.disabled ? '#3a4a63' : (o.accent ? PALETTE.ember : PALETTE.cyan);
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, o.small ? 12 : 13, o.disabled ? PALETTE.faint : (o.accent ? PALETTE.emberSoft : PALETTE.text), 'center', 700);
  if (!o.disabled) registerButton(input, x, y, w, h, action, label);
}

function drawStarfield(ctx, stars, camX, camY, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, PALETTE.spaceTop);
  grad.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Nebulae: big soft radial blobs, drawn first so stars sit on top.
  for (const n of stars.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  for (const layer of stars.layers) {
    for (const s of layer.points) {
      const px = (((s.x - camX * layer.parallax) % VIEW_W) + VIEW_W) % VIEW_W;
      const py = (((s.y - camY * layer.parallax) % VIEW_H) + VIEW_H) % VIEW_H;
      const tw = 0.55 + 0.45 * Math.sin(time * s.twinkle + s.phase);
      ctx.globalAlpha = s.alpha * tw;
      ctx.fillStyle = s.color;
      ctx.fillRect(px, py, s.size, s.size);
    }
  }
  ctx.globalAlpha = 1;
}

// A planet that reads as a place: banded disc, terminator shadow, craters,
// ring for gas giants, glow for lava cracks.
export function drawPlanetDisc(ctx, x, y, planet, time) {
  const r = planet.radius;
  const look = planet.look;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, look.bands[0]);
  g.addColorStop(0.55, look.base);
  g.addColorStop(1, '#05070c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  // Bands clipped to the disc.
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = look.bands[i % look.bands.length];
    const by = y - r + ((i + 0.5) / 3) * r * 2 + Math.sin(time * 0.2 + i) * 2;
    ctx.fillRect(x - r, by - r * 0.12, r * 2, r * 0.24);
  }
  // Craters from the planet's own seed.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#000000';
  const seed = planet.craterSeed;
  for (let i = 0; i < 6; i += 1) {
    const cx = x + (((seed >> (i * 3)) % 100) / 100 - 0.5) * r * 1.4;
    const cy = y + (((seed >> (i * 3 + 7)) % 100) / 100 - 0.5) * r * 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (planet.type === 'gas') {
    ctx.strokeStyle = 'rgba(232, 193, 132, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.28, -0.25, 0, Math.PI * 2); ctx.stroke();
  }
  if (planet.type === 'lava' || planet.type === 'volcanic') {
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 3 + planet.craterSeed % 10);
    ctx.strokeStyle = '#ff6a1f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y + r * 0.2);
    ctx.lineTo(x - r * 0.1, y - r * 0.3);
    ctx.lineTo(x + r * 0.4, y + r * 0.1);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Marker: unscanned planets get a faint ring, beacon worlds a gold one.
  if (!planet.scanned) {
    ctx.strokeStyle = 'rgba(223, 233, 245, 0.25)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (planet.beaconShard && !planet.relicTaken) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r + 14, time, time + Math.PI * 1.5); ctx.stroke();
  }
}

export function drawShip(ctx, x, y, angle, thrusting, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  if (thrusting) {
    const flick = 14 + Math.sin(time * 40) * 5;
    const g = ctx.createRadialGradient(0, 16, 0, 0, 16 + flick, flick);
    g.addColorStop(0, 'rgba(255, 190, 110, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 120, 40, 0.55)');
    g.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 16 + flick * 0.5, flick, 0, Math.PI * 2); ctx.fill();
  }
  // Hull: a swept dart with twin wings — one silhouette, readable at a glance.
  ctx.fillStyle = '#c8d4e4';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(5, -2); ctx.lineTo(16, 10); ctx.lineTo(6, 8);
  ctx.lineTo(4, 14); ctx.lineTo(-4, 14); ctx.lineTo(-6, 8);
  ctx.lineTo(-16, 10); ctx.lineTo(-5, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(3, -2); ctx.lineTo(-3, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6fd6ff';
  ctx.beginPath(); ctx.arc(0, -4, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRover(ctx, x, y, vx, time, scale) {
  const s = scale || 1;
  ctx.save();
  ctx.translate(x, y - (s - 1) * 8);
  ctx.scale(s, s);
  const bob = Math.sin(time * 10) * Math.min(2, Math.abs(vx) / 120);
  ctx.translate(0, -bob);
  ctx.fillStyle = '#c8d4e4';
  rr(ctx, -18, -16, 36, 12, 4); ctx.fill();
  ctx.fillStyle = '#ff8a3d';
  rr(ctx, -12, -24, 16, 8, 3); ctx.fill();
  ctx.fillStyle = '#6fd6ff';
  ctx.fillRect(6, -22, 8, 6);
  ctx.fillStyle = '#1c2029';
  ctx.beginPath(); ctx.arc(-10, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b6d8c';
  ctx.beginPath(); ctx.arc(-10, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHud(ctx, game, input) {
  const ship = game.ship;
  const survey = countSurveyed(game.sector);
  // DISCOVERED counts unique worlds touched — scanned OR landed — so it
  // never disagrees with SURVEY %, which counts the scanned share.
  let discovered = 0;
  for (const sys of game.sector.systems) {
    for (const p of sys.planets) if (p.scanned || p.landed) discovered += 1;
  }
  ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, 52);
  ctx.strokeStyle = 'rgba(111, 214, 255, 0.2)';
  ctx.beginPath(); ctx.moveTo(0, 52); ctx.lineTo(VIEW_W, 52); ctx.stroke();

  text(ctx, 'EMBER REACH', 16, 18, 15, PALETTE.text, 'left', 800);
  text(ctx, `${game.currentSystem.name} system  ·  ${game.shipName}`, 16, 38, 11, PALETTE.dim, 'left', 500);

  // Fuel bar.
  const fuelMax = maxFuel(ship);
  const fuelX = 300;
  text(ctx, 'FUEL', fuelX, 18, 11, PALETTE.dim, 'left', 700);
  ctx.fillStyle = '#1a2438';
  rr(ctx, fuelX, 26, 150, 12, 6); ctx.fill();
  const fuelRatio = ship.fuel / fuelMax;
  ctx.fillStyle = fuelRatio < 0.25 ? PALETTE.red : PALETTE.ember;
  if (fuelRatio > 0) { rr(ctx, fuelX, 26, 150 * fuelRatio, 12, 6); ctx.fill(); }
  text(ctx, `${Math.round(ship.fuel)} / ${fuelMax}`, fuelX + 158, 32, 12, PALETTE.text, 'left', 700);

  const stats = [
    ['CREDITS', `${Math.round(ship.credits)} cr`, PALETTE.gold],
    ['ORE', `${ship.ore}`, PALETTE.emberSoft],
    ['DATA', `${ship.data}`, PALETTE.cyan],
    ['RELICS', `${ship.relics}`, PALETTE.violet],
    ['DISCOVERED', `${discovered} / ${survey.total}`, PALETTE.green],
  ];
  let sx = 520;
  for (const [label, value, color] of stats) {
    text(ctx, label, sx, 18, 10, PALETTE.dim, 'left', 700);
    text(ctx, value, sx, 38, 15, color, 'left', 800);
    sx += 106;
  }
  // Survey % and beacon shards, right side.
  text(ctx, `SURVEY ${survey.pct}%`, VIEW_W - 185, 18, 11, PALETTE.dim, 'left', 700);
  text(ctx, `◆ ${ship.beaconShards} / 3 beacon shards`, VIEW_W - 185, 38, 13, PALETTE.gold, 'left', 800);

  // Bottom hint bar.
  ctx.fillStyle = 'rgba(5, 8, 16, 0.6)';
  ctx.fillRect(0, VIEW_H - 30, VIEW_W, 30);
  const hints = game.screen === 'map'
    ? 'Click a system to jump (fuel shown)  ·  [C] contracts  [B] upgrades  [J] log'
    : game.screen === 'surface'
      ? 'A / D drive  ·  Space jump  ·  collect nodes, avoid lava  ·  [X] return to orbit'
      : 'WASD / arrows thrust · [E] scan · [L] land · [M] map · [C] contracts · [B] upgrades · [J] log';
  text(ctx, hints, 16, VIEW_H - 15, 12, PALETTE.dim, 'left', 500);
  text(ctx, game.screen === 'fly' ? `nearest: ${game.nearestPlanet ? game.nearestPlanet.name : '—'}` : '', VIEW_W - 16, VIEW_H - 15, 12, PALETTE.cyan, 'right', 600);

  // Toast banner.
  if (game.survey.toast && game.time < game.survey.toastUntil) {
    const tw = ctx.measureText(game.survey.toast).width + 32;
    ctx.fillStyle = 'rgba(8, 14, 30, 0.9)';
    rr(ctx, (VIEW_W - tw) / 2, 64, tw, 30, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.ember; ctx.stroke();
    text(ctx, game.survey.toast, VIEW_W / 2, 80, 13, PALETTE.emberSoft, 'center', 700);
  }
}

function drawLogPanel(ctx, game, input) {
  const x = VIEW_W - 380, y = 64, w = 364, h = 460;
  panel(ctx, x, y, w, h, 'DISCOVERY LOG');
  const log = game.survey.log;
  if (log.length === 0) {
    text(ctx, 'Nothing logged yet.', x + 16, y + 70, 13, PALETTE.dim, 'left', 500);
    text(ctx, 'Scan a planet to start the log.', x + 16, y + 92, 12, PALETTE.faint, 'left', 500);
  }
  let ly = y + 62;
  for (const entry of log.slice(0, 9)) {
    text(ctx, entry.title, x + 16, ly, 13, PALETTE.text, 'left', 700);
    const words = entry.text.split(' ');
    let line = '';
    let lineY = ly + 16;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > w - 32) {
        text(ctx, line, x + 16, lineY, 12, PALETTE.dim, 'left', 500);
        line = word; lineY += 15;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) text(ctx, line, x + 16, lineY, 12, PALETTE.dim, 'left', 500);
    ly = lineY + 26;
    if (ly > y + h - 30) break;
  }
  drawButton(ctx, input, x + w - 96, y + h - 40, 80, 28, 'CLOSE', { type: 'closePanel' }, { small: true });
}

function drawContractsPanel(ctx, game, input) {
  const x = VIEW_W - 460, y = 64, w = 444, h = 568;
  panel(ctx, x, y, w, h, 'GUILD CONTRACTS');
  let cy = y + 56;
  for (const c of game.survey.contracts) {
    const status = c.paid ? 'PAID' : c.done ? 'COMPLETE' : c.accepted ? 'ACTIVE' : 'OPEN';
    const color = c.paid ? PALETTE.faint : c.done ? PALETTE.green : c.accepted ? PALETTE.cyan : PALETTE.text;
    text(ctx, c.name, x + 16, cy, 14, PALETTE.text, 'left', 700);
    text(ctx, status, x + w - 16, cy, 11, color, 'right', 800);
    text(ctx, `${c.giver}  ·  pays ${c.pay} cr`, x + 16, cy + 17, 11, PALETTE.dim, 'left', 500);
    // Progress counter for work under way, judged by the same measures
    // the contract itself checks — the board shows the depth it has.
    if (c.accepted && !c.done && !c.paid) {
      const prog = contractProgress(game.survey, game.sector, c, game.ship);
      text(ctx, `${prog.current} / ${prog.need}`, x + w - 16, cy + 17, 11, PALETTE.cyan, 'right', 700);
    }
    // Description wraps against the width really left beside the row's
    // button, clamped to two lines with an ellipsis — never overprinting
    // the next contract's title.
    const hasButton = !c.accepted || (c.done && !c.paid);
    const wrapW = w - 32 - (hasButton ? 108 : 0);
    ctx.font = '500 12px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    const lines = [];
    let line = '';
    for (const word of c.desc.split(' ')) {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width > wrapW && line) {
        lines.push(line);
        line = word;
      } else line = trial;
    }
    if (line) lines.push(line);
    if (lines.length > 2) {
      lines.length = 2;
      let tail = lines[1];
      while (tail && ctx.measureText(`${tail}…`).width > wrapW) {
        tail = tail.split(' ').slice(0, -1).join(' ');
      }
      lines[1] = `${tail}…`;
    }
    lines.forEach((l, i) => text(ctx, l, x + 16, cy + 33 + i * 14, 12, PALETTE.dim, 'left', 500));
    if (!c.accepted) drawButton(ctx, input, x + w - 96, cy + 8, 80, 26, 'ACCEPT', { type: 'acceptContract', id: c.id }, { small: true });
    else if (c.done && !c.paid) drawButton(ctx, input, x + w - 96, cy + 8, 80, 26, 'COLLECT', { type: 'collectContract', id: c.id }, { small: true, accent: true });
    cy += 58;
    if (cy > y + h - 60) break;
  }
  drawButton(ctx, input, x + w - 96, y + h - 40, 80, 28, 'CLOSE', { type: 'closePanel' }, { small: true });
}

function drawShopPanel(ctx, game, input) {
  const x = VIEW_W - 460, y = 64, w = 444, h = 520;
  panel(ctx, x, y, w, h, 'SHIP UPGRADES — MERIDIAN YARD');
  text(ctx, `Credits: ${Math.round(game.ship.credits)} cr`, x + 16, y + 56, 13, PALETTE.gold, 'left', 700);
  let uy = y + 84;
  for (const up of game.upgradeDefs) {
    const level = game.ship.upgrades[up.id];
    const owned = level >= up.max;
    const cost = owned ? null : up.cost[level];
    text(ctx, up.name, x + 16, uy, 14, PALETTE.text, 'left', 700);
    text(ctx, owned ? 'MAXED' : `Lv ${level} → ${level + 1}  ·  ${cost} cr`, x + w - 16, uy, 11, owned ? PALETTE.green : PALETTE.dim, 'right', 700);
    text(ctx, up.desc, x + 16, uy + 18, 12, PALETTE.dim, 'left', 500);
    if (!owned) {
      drawButton(ctx, input, x + w - 96, uy + 32, 80, 26, 'BUY', { type: 'buyUpgrade', id: up.id }, { small: true, accent: true, disabled: game.ship.credits < cost });
    }
    uy += 76;
  }
  const sys = game.currentSystem;
  if (sys.station) {
    text(ctx, 'Fuel station here — refuel and sell your hold.', x + 16, uy + 8, 12, PALETTE.cyan, 'left', 600);
    drawButton(ctx, input, x + 16, uy + 30, 150, 30, `REFUEL (${game.refuelCost} cr)`, { type: 'refuel' }, { small: true, disabled: game.ship.fuel >= maxFuel(game.ship) || game.ship.credits < game.refuelCost });
    drawButton(ctx, input, x + 176, uy + 30, 150, 30, 'SELL HOLD', { type: 'sellHold' }, { small: true, disabled: game.ship.ore + game.ship.data + game.ship.relics === 0 });
  } else {
    text(ctx, 'No fuel station in this system — jump to a station system to refuel and sell.', x + 16, uy + 8, 12, PALETTE.dim, 'left', 500);
  }
  drawButton(ctx, input, x + w - 96, y + h - 40, 80, 28, 'CLOSE', { type: 'closePanel' }, { small: true });
}

function drawPlanetPanel(ctx, game, input) {
  const p = game.selectedPlanet;
  if (!p) return;
  const x = 16, y = 64, w = 330, h = 300;
  panel(ctx, x, y, w, h, p.name.toUpperCase());
  text(ctx, `${p.type} world  ·  ${p.systemName} system`, x + 16, y + 56, 12, PALETTE.dim, 'left', 600);
  if (p.scanned) {
    text(ctx, `Ore yield: ${p.ore - p.oreMined} units left`, x + 16, y + 84, 13, PALETTE.text, 'left', 600);
    text(ctx, `Data caches: ${p.data - p.dataMined}`, x + 16, y + 106, 13, PALETTE.text, 'left', 600);
    text(ctx, p.relic && !p.relicTaken ? `Relic: ${p.beaconShard ? 'BEACON SHARD ◆' : 'present — land to dig it out'}` : 'Relic: none', x + 16, y + 128, 13, p.relic && !p.relicTaken ? PALETTE.gold : PALETTE.dim, 'left', 600);
    text(ctx, p.anomaly ? `Anomaly: ${p.anomaly}` : 'Anomaly: none detected', x + 16, y + 150, 13, p.anomaly ? PALETTE.violet : PALETTE.dim, 'left', 600);
    text(ctx, p.landed ? 'Landed here before.' : 'Never landed.', x + 16, y + 172, 12, PALETTE.dim, 'left', 500);
  } else {
    text(ctx, 'Unscanned. Hold [E] near the planet', x + 16, y + 84, 13, PALETTE.text, 'left', 600);
    text(ctx, 'to reveal its yields and anomalies.', x + 16, y + 106, 13, PALETTE.text, 'left', 600);
  }
  drawButton(ctx, input, x + 16, y + 200, 140, 34, p.scanned ? 'SCANNED ✓' : 'SCAN [E]', { type: 'scanPlanet' }, { disabled: p.scanned });
  drawButton(ctx, input, x + 172, y + 200, 140, 34, 'LAND [L]', { type: 'landPlanet' }, { accent: true });
  drawButton(ctx, input, x + w - 96, y + h - 40, 80, 28, 'CLOSE', { type: 'closePanel' }, { small: true });
}

function drawMapView(ctx, game, input) {
  const camX = 0, camY = 0;
  drawStarfield(ctx, game.stars, camX, camY, game.time);
  text(ctx, `${game.sectorName} — SECTOR CHART`, 16, 72, 18, PALETTE.text, 'left', 800);
  text(ctx, 'Click a system to jump. Fuel cost is priced by distance — a long jump is a real decision.', 16, 94, 12, PALETTE.dim, 'left', 500);
  // Jump range lines from the current system.
  const cur = game.currentSystem;
  for (const sys of game.sector.systems) {
    if (sys === cur) continue;
    const cost = jumpFuelCost(cur, sys);
    const reachable = game.ship.fuel >= cost;
    ctx.strokeStyle = reachable ? 'rgba(111, 214, 255, 0.25)' : 'rgba(255, 93, 108, 0.18)';
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(cur.x, cur.y); ctx.lineTo(sys.x, sys.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const sys of game.sector.systems) {
    const isCurrent = sys === cur;
    const cost = isCurrent ? 0 : jumpFuelCost(cur, sys);
    const reachable = isCurrent || game.ship.fuel >= cost;
    const glow = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, sys.starRadius * 2.4);
    glow.addColorStop(0, sys.starColor);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sys.x, sys.y, sys.starRadius * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sys.starColor;
    ctx.beginPath(); ctx.arc(sys.x, sys.y, sys.starRadius * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isCurrent ? PALETTE.ember : 'rgba(223, 233, 245, 0.5)';
    ctx.lineWidth = isCurrent ? 2.5 : 1;
    ctx.beginPath(); ctx.arc(sys.x, sys.y, sys.starRadius * 0.75, 0, Math.PI * 2); ctx.stroke();
    const surveyed = sys.planets.filter((p) => p.scanned).length;
    text(ctx, sys.name, sys.x, sys.y - sys.starRadius - 14, 13, isCurrent ? PALETTE.emberSoft : PALETTE.text, 'center', 700);
    text(ctx, `${surveyed}/4 surveyed${sys.station ? '  ·  STN' : ''}`, sys.x, sys.y + sys.starRadius + 14, 11, PALETTE.dim, 'center', 500);
    if (!isCurrent) text(ctx, `${cost} fuel`, sys.x, sys.y + sys.starRadius + 30, 11, reachable ? PALETTE.cyan : PALETTE.red, 'center', 700);
    if (isCurrent) {
      text(ctx, '◈ YOU ARE HERE', sys.x, sys.y + sys.starRadius + 30, 11, PALETTE.ember, 'center', 800);
    }
    if (!isCurrent) registerButton(input, sys.x - 46, sys.y - 46, 92, 92, { type: 'jumpTo', id: sys.id }, sys.name);
  }
  drawButton(ctx, input, 16, 116, 170, 32, '◀ BACK TO SYSTEM [M]', { type: 'toFly' }, { small: true });
}

function drawFlyView(ctx, game, input) {
  const ship = game.ship;
  const camX = ship.x - VIEW_W / 2;
  const camY = ship.y - VIEW_H / 2;
  drawStarfield(ctx, game.stars, camX, camY, game.time);
  const sys = game.currentSystem;
  // System star at the origin, with a big glow.
  const sx = -camX, sy = -camY;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, sys.starRadius * 4);
  glow.addColorStop(0, sys.starColor);
  glow.addColorStop(0.35, 'rgba(255, 180, 90, 0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sx, sy, sys.starRadius * 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sys.starColor;
  ctx.beginPath(); ctx.arc(sx, sy, sys.starRadius, 0, Math.PI * 2); ctx.fill();
  text(ctx, sys.name.toUpperCase(), sx, sy + sys.starRadius + 18, 12, PALETTE.dim, 'center', 700);

  // Orbit rings + planets.
  game.nearestPlanet = null;
  let nearestDist = Infinity;
  for (const p of sys.planets) {
    ctx.strokeStyle = 'rgba(143, 163, 192, 0.18)';
    ctx.beginPath(); ctx.ellipse(sx, sy, p.orbitRadius, p.orbitRadius * 0.82, 0, 0, Math.PI * 2); ctx.stroke();
    const pos = planetPosition(p, game.time);
    const px = pos.x - camX, py = pos.y - camY;
    drawPlanetDisc(ctx, px, py, p, game.time);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    if (d < nearestDist) { nearestDist = d; game.nearestPlanet = p; }
    text(ctx, p.name, px, py - p.radius - 14, 12, p.scanned ? PALETTE.text : PALETTE.dim, 'center', 600);
    if (p.scanned) text(ctx, p.type, px, py + p.radius + 14, 11, PALETTE.faint, 'center', 500);
    // Scan ring while a scan is running.
    if (game.survey.scanTarget === p) {
      const prog = game.survey.scanProgress;
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, p.radius + 18 + (1 - prog) * 60, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(111, 214, 255, 0.4)';
      ctx.beginPath(); ctx.arc(px, py, p.radius + 30, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
      text(ctx, `SCANNING… ${Math.round(prog * 100)}%`, px, py - p.radius - 30, 12, PALETTE.cyan, 'center', 700);
    }
    registerButton(input, px - p.radius - 10, py - p.radius - 10, (p.radius + 10) * 2, (p.radius + 10) * 2, { type: 'selectPlanet', id: p.id }, p.name);
  }

  // Ship exhaust + ship at screen centre of the camera.
  for (const pt of ship.trail) {
    const px = pt.x - camX, py = pt.y - camY;
    ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.7;
    ctx.fillStyle = '#ff9a4d';
    ctx.beginPath(); ctx.arc(px, py, 3 + (1 - pt.life / pt.max) * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawShip(ctx, VIEW_W / 2, VIEW_H / 2, ship.angle, ship.thrusting, game.time);

  // Velocity vector: a short line showing drift direction — thrust you can see.
  if (Math.hypot(ship.vx, ship.vy) > 20) {
    ctx.strokeStyle = 'rgba(111, 214, 255, 0.5)';
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2, VIEW_H / 2);
    ctx.lineTo(VIEW_W / 2 + ship.vx * 0.25, VIEW_H / 2 + ship.vy * 0.25);
    ctx.stroke();
  }

  // Nearest-planet action strip.
  if (game.nearestPlanet && nearestDist < 400) {
    const p = game.nearestPlanet;
    const inScan = nearestDist < scanRange(ship) + p.radius;
    const inLand = nearestDist < 150 + p.radius;
    const bx = VIEW_W / 2 - 190, by = VIEW_H - 92;
    ctx.fillStyle = 'rgba(8, 14, 30, 0.85)';
    rr(ctx, bx, by, 380, 46, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.stroke();
    text(ctx, `${p.name} — ${Math.round(nearestDist)}u`, bx + 14, by + 23, 13, PALETTE.text, 'left', 700);
    drawButton(ctx, input, bx + 200, by + 8, 80, 30, 'SCAN', { type: 'scanPlanet' }, { small: true, disabled: !inScan || p.scanned });
    drawButton(ctx, input, bx + 288, by + 8, 80, 30, 'LAND', { type: 'landPlanet' }, { small: true, accent: true, disabled: !inLand });
  }
}

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function surfY(run, wx) {
  const idx = Math.max(0, Math.min(run.terrain.length - 1, Math.floor(wx / 16)));
  return ROVER_GROUND + run.terrain[idx];
}

// The neighbour world in a surface sky: a shaded, banded disc with a
// terminator and a ring — a planet, not a blob. Sits clear of the HUD.
function drawSkyPlanet(ctx, x, y, r, look) {
  // Ring, back half.
  ctx.strokeStyle = 'rgba(223, 233, 245, 0.30)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.36, -0.3, Math.PI, Math.PI * 2); ctx.stroke();
  // Disc with a lit upper-left face.
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, look.bands[0]);
  g.addColorStop(0.55, look.base);
  g.addColorStop(1, '#05070c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = look.bands[i % look.bands.length];
    const by = y - r + ((i + 0.5) / 3) * r * 2;
    ctx.fillRect(x - r, by - r * 0.12, r * 2, r * 0.24);
  }
  ctx.restore();
  // Terminator: the lower-right falls away into shadow.
  const term = ctx.createRadialGradient(x + r * 0.55, y + r * 0.5, r * 0.2, x + r * 0.3, y + r * 0.3, r * 1.5);
  term.addColorStop(0, 'rgba(0,0,0,0.55)');
  term.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  term.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = term;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  // Ring, front half.
  ctx.strokeStyle = 'rgba(223, 233, 245, 0.45)';
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.36, -0.3, 0, Math.PI); ctx.stroke();
}

// A distant hill silhouette: seeded sine ridges scrolling at a fraction
// of the camera, so the surface has depth behind the rover's own ground.
function drawHills(ctx, seed, parallax, baseY, amp, camX, color, alpha) {
  const rng = mulberry32(seed);
  const ph1 = rng() * 10;
  const ph2 = rng() * 10;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let sx = 0; sx <= VIEW_W; sx += 16) {
    const wx = sx + camX * parallax;
    const hgt = Math.sin(wx * 0.004 + ph1) * amp * 0.6 + Math.sin(wx * 0.0113 + ph2) * amp * 0.4;
    ctx.lineTo(sx, baseY + hgt);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

// One surface landmark, drawn standing on the ground line at (x, y).
function drawProp(ctx, prop, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(prop.scale, prop.scale);
  if (prop.kind === 'rock') {
    ctx.fillStyle = '#767d88';
    ctx.beginPath();
    ctx.moveTo(-15, 0); ctx.lineTo(-7, -11); ctx.lineTo(3, -14); ctx.lineTo(13, -5); ctx.lineTo(15, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(3, -14); ctx.lineTo(13, -5); ctx.lineTo(15, 0); ctx.lineTo(2, 0);
    ctx.closePath(); ctx.fill();
  } else if (prop.kind === 'crystal') {
    ctx.fillStyle = '#b79cff';
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-3, -30); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0c8ff';
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(8, -18); ctx.lineTo(13, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(183, 156, 255, 0.35)';
    ctx.beginPath(); ctx.arc(0, -12, 16, 0, Math.PI * 2); ctx.fill();
  } else if (prop.kind === 'iceshard') {
    ctx.fillStyle = '#cfe8f5';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-2, -26); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2f9fd';
    ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(9, -15); ctx.lineTo(13, 0); ctx.closePath(); ctx.fill();
  } else if (prop.kind === 'ruin') {
    ctx.fillStyle = '#8a8178';
    ctx.fillRect(-15, -26, 7, 26);
    ctx.fillRect(9, -20, 7, 20);
    ctx.fillRect(-17, -32, 36, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-15, -26, 7, 4);
    ctx.fillRect(-2, -32, 3, 7);
  } else if (prop.kind === 'vent') {
    ctx.fillStyle = '#3a3230';
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(0, -19); ctx.lineTo(13, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a3d';
    ctx.beginPath(); ctx.ellipse(0, -17, 4, 2, 0, 0, Math.PI * 2); ctx.fill();
    const rise = (time * 16 + prop.variant * 13) % 26;
    ctx.globalAlpha = 0.30 * (1 - rise / 26);
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(prop.variant * 3 - 3, -24 - rise, 5 + rise * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else if (prop.kind === 'tree') {
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(-2, -15, 5, 15);
    ctx.fillStyle = '#2fae5f';
    ctx.beginPath(); ctx.arc(-6, -20, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#176b34';
    ctx.beginPath(); ctx.arc(0, -14, 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawSurfaceView(ctx, game, input) {
  const run = game.roverRun;
  const p = run.planet;
  const look = p.look;
  // Sky: planet's own sky colour + stars + a big parent planet in the sky.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, look.sky);
  grad.addColorStop(1, '#05070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStarfield(ctx, game.stars, run.x * 0.2, 0, game.time);
  const camX = Math.max(0, Math.min(run.width - VIEW_W, run.x - VIEW_W / 2));
  // A ringed neighbour world hangs in the sky, clear of the HUD bands.
  drawSkyPlanet(ctx, 1000, 168, 54, look);
  // Horizon glow: the sky warms where it meets the ground.
  const glow = ctx.createRadialGradient(VIEW_W / 2, ROVER_GROUND, 60, VIEW_W / 2, ROVER_GROUND, 720);
  glow.addColorStop(0, hexToRgba(look.bands[0], 0.20));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 180, VIEW_W, VIEW_H - 180);
  // Parallax hill layers behind the rover's ground.
  drawHills(ctx, p.terrainSeed + 5, 0.25, 452, 58, camX, look.ground, 0.38);
  drawHills(ctx, p.terrainSeed + 9, 0.5, 506, 44, camX, look.ground, 0.62);
  // Terrain polygon.
  ctx.fillStyle = look.ground;
  ctx.beginPath();
  ctx.moveTo(-camX, VIEW_H);
  for (let sx = 0; sx <= VIEW_W; sx += 8) {
    const wx = sx + camX;
    const idx = Math.max(0, Math.min(run.terrain.length - 1, Math.floor(wx / 16)));
    ctx.lineTo(sx, ROVER_GROUND + run.terrain[idx]);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath(); ctx.fill();
  // Terrain detail: darker speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 40; i += 1) {
    const wx = ((i * 173) % run.width) - camX;
    if (wx < 0 || wx > VIEW_W) continue;
    const idx = Math.max(0, Math.min(run.terrain.length - 1, Math.floor(((i * 173) % run.width) / 16)));
    ctx.fillRect(wx, ROVER_GROUND + run.terrain[idx] + 8, 5, 3);
  }
  // Surface props: landmarks standing on the ground line.
  for (const prop of run.props || []) {
    const px = prop.x - camX;
    if (px < -60 || px > VIEW_W + 60) continue;
    drawProp(ctx, prop, px, surfY(run, prop.x), game.time);
  }
  // Lava hazard pools, seated on the terrain height at the pool's centre.
  for (const hz of run.hazards) {
    const hx = hz.x - camX;
    if (hx + hz.w < 0 || hx > VIEW_W) continue;
    const gy = surfY(run, hz.x + hz.w / 2);
    ctx.fillStyle = '#ff5a1f';
    ctx.beginPath(); ctx.ellipse(hx + hz.w / 2, gy + 4, hz.w / 2, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(hx + hz.w / 2, gy + 2, hz.w / 3, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Nodes: ore (ember diamonds), data (cyan squares), relic/beacon (gold)
  // — each with a glow halo and a floating label, so a frame names them.
  for (const node of run.nodes) {
    if (node.taken) continue;
    const nx = node.x - camX;
    if (nx < -20 || nx > VIEW_W + 20) continue;
    const ny = surfY(run, node.x) - 26 + Math.sin(game.time * 2 + node.bob) * 3;
    const haloRgb = node.kind === 'ore' ? '255,138,61' : node.kind === 'data' ? '111,214,255' : '255,209,102';
    const pulse = 0.26 + 0.10 * Math.sin(game.time * 3 + node.bob);
    const halo = ctx.createRadialGradient(nx, ny, 2, nx, ny, 24);
    halo.addColorStop(0, `rgba(${haloRgb},${pulse})`);
    halo.addColorStop(1, `rgba(${haloRgb},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(nx, ny, 24, 0, Math.PI * 2); ctx.fill();
    if (node.kind === 'ore') {
      ctx.fillStyle = PALETTE.ember;
      ctx.save(); ctx.translate(nx, ny); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore();
    } else if (node.kind === 'data') {
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(nx - 7, ny - 7, 14, 14);
    } else {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(nx, ny, 11, 0, Math.PI * 2); ctx.fill();
      text(ctx, '◆', nx, ny + 1, 12, '#3a2a00', 'center', 800);
    }
    const label = node.kind === 'ore' ? 'ORE' : node.kind === 'data' ? 'DATA' : node.kind === 'beacon' ? 'BEACON' : 'RELIC';
    const labelColor = node.kind === 'ore' ? PALETTE.emberSoft : node.kind === 'data' ? PALETTE.cyan : PALETTE.gold;
    ctx.font = '800 10px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(3, 5, 10, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText(label, nx, ny - 24);
    ctx.fillStyle = labelColor;
    ctx.fillText(label, nx, ny - 24);
  }
  // Rover + dust.
  const rx = run.x - camX;
  const ry = run.y;
  for (const pt of run.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.8;
    ctx.fillStyle = '#d8c9a8';
    ctx.fillRect(pt.x - camX, pt.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  drawRover(ctx, rx, ry, run.vx, game.time, 1.35);

  // Surface HUD strip.
  ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
  ctx.fillRect(0, 52, VIEW_W, 40);
  text(ctx, `SURFACE — ${p.name} (${p.type})`, 16, 72, 14, PALETTE.text, 'left', 800);
  text(ctx, `ROVER HULL ${Math.round(run.hull)}%`, 420, 72, 12, run.hull < 40 ? PALETTE.red : PALETTE.green, 'left', 700);
  text(ctx, `HAUL: ${run.haul.ore} ore · ${run.haul.data} data${run.haul.relic ? ' · RELIC ◆' : ''}${run.haul.beacon ? ' · BEACON SHARD ◆' : ''}`, 640, 72, 12, PALETTE.gold, 'left', 700);
  drawButton(ctx, input, VIEW_W - 190, 60, 174, 26, 'RETURN TO ORBIT [X]', { type: 'returnOrbit' }, { small: true });
}

const ROVER_GROUND = 560;

function drawTitle(ctx, game, input) {
  drawStarfield(ctx, game.stars, 0, 0, game.time);
  // A hero planet + ship silhouette behind the title.
  drawPlanetDisc(ctx, 1020, 520, { radius: 150, look: PLANET_TYPES.jungle, type: 'jungle', craterSeed: 12345, scanned: true, beaconShard: false, relicTaken: false }, game.time);
  drawShip(ctx, 300, 610, -0.5, true, game.time);
  text(ctx, 'EMBER REACH', 90, 190, 72, PALETTE.text, 'left', 800);
  text(ctx, 'A Meridian Survey  ·  chart the sector, find the Ancient Beacon', 92, 246, 18, PALETTE.cyan, 'left', 500);
  text(ctx, '12 star systems  ·  48 named worlds  ·  3 beacon shards  ·  one tank of fuel at a time', 92, 282, 14, PALETTE.dim, 'left', 500);
  drawButton(ctx, input, 92, 330, 240, 52, 'BEGIN SURVEY  ▶', { type: 'startGame' }, { accent: true });
  text(ctx, 'WASD / arrows — thrust & drift     E — scan     L — land the rover     M — star map', 92, 420, 13, PALETTE.dim, 'left', 500);
  text(ctx, 'C — guild contracts     B — upgrades & fuel station     J — discovery log', 92, 444, 13, PALETTE.dim, 'left', 500);
  text(ctx, 'Fuel burns on every thrust and every jump. Scan first, land where it pays, sell the haul,', 92, 486, 12, PALETTE.faint, 'left', 500);
  text(ctx, 'and bring all three Beacon Shards home to finish the chart.', 92, 506, 12, PALETTE.faint, 'left', 500);
}

function drawDebrief(ctx, game, input) {
  drawStarfield(ctx, game.stars, 0, 0, game.time);
  panel(ctx, 290, 110, 700, 480, 'CHART COMPLETE — THE ANCIENT BEACON');
  const survey = countSurveyed(game.sector);
  text(ctx, 'All three Beacon Shards are aboard. The Ancient Beacon', 640, 190, 15, PALETTE.text, 'center', 600);
  text(ctx, 'lights up on the chart — and the Ember Reach is yours.', 640, 214, 15, PALETTE.text, 'center', 600);
  const rows = [
    ['Worlds surveyed', `${survey.scanned} / ${survey.total}`],
    ['Worlds landed on', `${survey.landed}`],
    ['Ore hauled', `${game.survey.stats.oreMined} units`],
    ['Relics recovered', `${game.survey.stats.relicsFound}`],
    ['Anomalies logged', `${game.survey.stats.anomaliesLogged}`],
    ['Contracts completed', `${game.survey.contracts.filter((c) => c.done).length} / ${game.survey.contracts.length}`],
    ['Credits earned', `${Math.round(game.ship.credits)} cr`],
    ['Discoveries logged', `${game.survey.log.length}`],
  ];
  let ry = 260;
  for (const [label, value] of rows) {
    text(ctx, label, 360, ry, 14, PALETTE.dim, 'left', 600);
    text(ctx, value, 920, ry, 14, PALETTE.gold, 'right', 800);
    ry += 30;
  }
  text(ctx, 'The Guild raises a glass to the Wayfarer. Keep flying, Surveyor.', 640, ry + 12, 13, PALETTE.cyan, 'center', 600);
  drawButton(ctx, input, 530, 520, 220, 44, 'KEEP EXPLORING  ▶', { type: 'closeDebrief' }, { accent: true });
}

// Trauma-based shake: summed sines under a decaying trauma value.
export function shakeOffset(game, realDt) {
  if (game.shake <= 0) return { x: 0, y: 0 };
  game.shake = Math.max(0, game.shake - 1.4 * realDt);
  const s = game.shake * game.shake;
  game.shakeT += realDt * 30;
  return { x: 12 * s * Math.sin(game.shakeT * 1.7), y: 8 * s * Math.sin(game.shakeT * 2.3) };
}

export function addShake(game, amount) {
  game.shake = Math.min(1, game.shake + amount);
}

export function renderGame(ctx, game, input) {
  ctx.save();
  const off = shakeOffset(game, game.realDt);
  ctx.translate(off.x, off.y);
  if (game.screen === 'title') drawTitle(ctx, game, input);
  else if (game.screen === 'map') drawMapView(ctx, game, input);
  else if (game.screen === 'surface') drawSurfaceView(ctx, game, input);
  else if (game.screen === 'debrief') drawDebrief(ctx, game, input);
  else drawFlyView(ctx, game, input);
  ctx.restore();

  if (game.screen !== 'title' && game.screen !== 'debrief') drawHud(ctx, game, input);
  if (game.panel === 'log') drawLogPanel(ctx, game, input);
  else if (game.panel === 'contracts') drawContractsPanel(ctx, game, input);
  else if (game.panel === 'shop') drawShopPanel(ctx, game, input);
  else if (game.panel === 'planet') drawPlanetPanel(ctx, game, input);
}
