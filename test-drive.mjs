// Headless test driver for EMBER REACH: launches chrome-headless-shell with
// remote debugging, loads the game, collects console errors + failed
// requests, measures fps, plays scripted input, and takes screenshots.
// Usage: node test-drive.mjs <url> <outPrefix> [actions...]
// Actions: wait:ms, key:CODE, keydown:CODE, keyup:CODE, click:x,y, shot:name
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell`;
const PORT = 9222;

const [url, outPrefix, ...actions] = process.argv.slice(2);
if (!url) { console.error('usage: node test-drive.mjs <url> [actions]'); process.exit(2); }

const chrome = spawn(CHROME, [
  '--headless', '--no-sandbox', '--disable-gpu', '--window-size=1280,720',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/ember-chrome-profile', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWsUrl() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await res.json();
      return j.webSocketDebuggerUrl;
    } catch { await sleep(250); }
  }
  throw new Error('chrome did not start');
}

let msgId = 0;
const pending = new Map();
let ws;
const events = [];
const consoleErrors = [];
const failedRequests = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function main() {
  const browserWs = await getWsUrl();
  ws = new WebSocket(browserWs);
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    } else if (m.method) {
      events.push(m);
      if (m.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(m.params.exceptionDetails?.exception?.description || JSON.stringify(m.params.exceptionDetails));
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        consoleErrors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
      }
      if (m.method === 'Network.loadingFailed') {
        failedRequests.push(m.params.errorText || 'loadingFailed');
      }
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
        failedRequests.push(`${m.params.response.status} ${m.params.response.url}`);
      }
    }
  };
  const createRes = await send('Target.createTarget', { url: 'about:blank' });
  const targetId = createRes.targetId;
  let targetWsUrl = null;
  for (let i = 0; i < 20 && !targetWsUrl; i += 1) {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const t = list.find((x) => x.id === targetId);
    if (t) targetWsUrl = t.webSocketDebuggerUrl;
    else await sleep(250);
  }
  if (!targetWsUrl) throw new Error('target not in /json/list');
  const targetWs = new WebSocket(targetWsUrl);
  ws = targetWs;
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    } else if (m.method) {
      if (m.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(m.params.exceptionDetails?.exception?.description || JSON.stringify(m.params.exceptionDetails));
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        consoleErrors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
      }
      if (m.method === 'Network.loadingFailed') failedRequests.push(m.params.errorText || 'loadingFailed');
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
        failedRequests.push(`${m.params.response.status} ${m.params.response.url}`);
      }
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(2500);

  // Sanity: game booted?
  const boot = await send('Runtime.evaluate', { expression: `window.__game ? ({screen: window.__game.screen, planets: window.__game.sector.systems.length, fps: window.__game.fps}) : 'NO GAME OBJECT'`, returnByValue: true });
  console.log('BOOT:', JSON.stringify(boot.result?.value));

  // FPS over 5s.
  const fpsRes = await send('Runtime.evaluate', {
    expression: `new Promise((resolve) => { let n = 0; const t0 = performance.now(); function tick() { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(tick); else resolve((n / (performance.now() - t0) * 1000).toFixed(1)); } requestAnimationFrame(tick); })`,
    awaitPromise: true, returnByValue: true,
  });
  console.log('FPS:', fpsRes.result?.value);

  for (const act of actions) {
    const sep = act.indexOf(':');
    const kind = sep === -1 ? act : act.slice(0, sep);
    const arg = sep === -1 ? '' : act.slice(sep + 1);
    if (kind === 'wait') await sleep(Number(arg));
    else if (kind === 'key') {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code: arg, key: arg });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', code: arg, key: arg });
      await sleep(120);
    } else if (kind === 'keydown') {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code: arg, key: arg });
    } else if (kind === 'keyup') {
      await send('Input.dispatchKeyEvent', { type: 'keyUp', code: arg, key: arg });
    } else if (kind === 'click') {
      const [x, y] = arg.split(',').map(Number);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      await sleep(150);
    } else if (kind === 'eval') {
      const res = await send('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true });
      console.log('EVAL:', JSON.stringify(res.result?.value));
    } else if (kind === 'shot') {
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
      writeFileSync(arg, Buffer.from(shot.data, 'base64'));
      console.log('SHOT:', arg);
    }
  }

  const state = await send('Runtime.evaluate', {
    expression: `({screen: window.__game.screen, panel: window.__game.panel, fuel: Math.round(window.__game.ship.fuel), credits: Math.round(window.__game.ship.credits), log: window.__game.survey.log.length, fps: window.__game.fps, shipX: Math.round(window.__game.ship.x), shipY: Math.round(window.__game.ship.y)})`,
    returnByValue: true,
  });
  console.log('STATE:', JSON.stringify(state.result?.value));
  console.log('CONSOLE_ERRORS:', JSON.stringify(consoleErrors));
  console.log('FAILED_REQUESTS:', JSON.stringify(failedRequests));
  chrome.kill();
  process.exit(0);
}

main().catch((e) => { console.error('DRIVER ERROR:', e.message); chrome.kill(); process.exit(1); });
