// The light switch: a cord to pull, hanging between the page and Tellry. Light itself is ../light.js.
import { $, middle, onResize, root, still, view, wide } from './core.js';
import { onBeat, wake } from './desk.js';

/** Makes a change that spreads out from a point in the window, or, with `closing`, closes into it. */
export function reveal(change, { x, y }, closing = false) {
  const run = () => {
    root.classList.add('switching'); // nothing else fades meanwhile
    change();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('switching')));
  };
  if (still.matches || document.hidden || !document.startViewTransition) return run();
  const { width, height } = view(), radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 20;
  const circles = [0, radius].map((r) => `circle(${r}px at ${x}px ${y}px)`);
  root.dataset.light = closing ? 'out' : 'on';
  const transition = document.startViewTransition(run);
  let sweep;
  transition.updateCallbackDone.catch(() => {});
  transition.finished.catch(() => {}).then(() => sweep?.cancel());
  transition.ready.then(() => {
    sweep = root.animate({ clipPath: closing ? circles.reverse() : circles }, {
      duration: closing ? 640 : 780,
      easing: closing ? 'cubic-bezier(0.45, 0, 0.7, 0.35)' : 'cubic-bezier(0.25, 0.6, 0.3, 1)',
      fill: 'both',
      pseudoElement: `::view-transition-${closing ? 'old' : 'new'}(root)`,
    });
  }).catch(() => {}); // the page changed all the same, only without the sweep
}

const cord = $('.cord'), knob = $('button', cord), string = $('svg path', cord);

// Clean snap. Fetch the two small clicks ahead of time, but only open the speakers on a pull.
// Web Audio lets the click mix with the reader without taking over its media controls.
let speakers;
function clickFor(mode) {
  let bytes, decoded;
  const load = () => bytes ??= fetch(`home/clean-${mode}.wav`)
    .then((response) => response.ok ? response.arrayBuffer() : null).catch(() => null);
  if (!navigator.connection?.saveData) load();
  return () => decoded ??= load().then((data) => data && speakers.decodeAudioData(data)).catch(() => null);
}
const lightsOut = clickFor('dark'), lightsOn = clickFor('light');

function prepareClick() {
  try {
    speakers ??= new AudioContext();
    if (speakers.state !== 'running') speakers.resume().catch(() => {});
    lightsOut();
    lightsOn();
  } catch { /* The switch still works without audio. */ }
}

async function snap(dark) {
  if (!speakers) return;
  const start = performance.now(), buffer = await (dark ? lightsOut() : lightsOn());
  // A slow download mustn't produce a stray click later.
  if (!buffer || speakers.state !== 'running' || document.hidden || performance.now() - start > 100) return;
  const source = speakers.createBufferSource(), volume = speakers.createGain();
  source.buffer = buffer;
  volume.gain.value = 0.75;
  source.connect(volume).connect(speakers.destination);
  source.start();
}

function flip() {
  const dark = !window.light.dark;
  snap(dark);
  reveal(() => window.light.set(dark), middle(knob.getBoundingClientRect()), dark);
}
const show = () => knob.setAttribute('aria-checked', window.light.dark);
addEventListener('lightchange', show);
show();

/* ---------- nine points on a string, with a weight at the end ---------- */

const POINTS = 9;
let points = []; // { x, y } now, and { px, py } a moment ago
let length = 0, hold = null, restless = 0, owed = 0;

function hang() {
  const want = wide.matches ? 136 : 98;
  if (want === length) return;
  length = want;
  points = Array.from({ length: POINTS }, (_, n) => { const y = length * n / (POINTS - 1); return { x: 0, y, px: 0, py: y }; });
  drawCord();
}
function drawCord() {
  const to = (value) => value.toFixed(1), end = points.at(-1);
  let path = 'M0 0';
  for (let n = 1; n < POINTS - 1; n++) {
    const [a, b] = [points[n], points[n + 1]];
    path += `Q${to(a.x)} ${to(a.y)} ${to((a.x + b.x) / 2)} ${to((a.y + b.y) / 2)}`;
  }
  string.setAttribute('d', `${path}L${to(end.x)} ${to(end.y)}`);
  knob.style.transform = `translate(${to(end.x)}px, ${to(end.y)}px)`;
}
function swing() {
  const end = points.at(-1), link = length / (POINTS - 1);
  let most = 0;
  for (const point of points.slice(1)) {
    const held = point === end && hold;
    const across = held ? (hold.x - point.x) * 0.4 : Math.max(-6, Math.min(6, (point.x - point.px) * 0.988));
    const down = held ? (hold.y - point.y) * 0.4 : Math.max(-2, (point.y - point.py) * 0.988) + 0.11;
    Object.assign(point, { px: point.x, py: point.y, x: point.x + across, y: point.y + down });
    if (!held) most = Math.max(most, Math.abs(across) + Math.abs(down - 0.11));
  }
  for (let pass = 0; pass < 8; pass++) for (let n = 1; n < POINTS; n++) {
    const a = points[n - 1], b = points[n], dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 1, off = (far - link) / far;
    const held = b === end && hold, moveA = n === 1 ? 0 : held ? 1 : 0.5, moveB = held ? 0 : n === 1 ? 1 : 0.5;
    a.x += dx * off * moveA;
    a.y += dy * off * moveA;
    b.x -= dx * off * moveB;
    b.y -= dy * off * moveB;
  }
  return most;
}
onBeat((seconds) => {
  if (!hold && restless <= 0) return false;
  let most = 0;
  for (owed += seconds * 180; owed >= 1; owed--) most = Math.max(most, swing());
  restless = hold || most > 0.06 || Math.abs(points.at(-1).x) > 1.5 ? 0.7 : restless - seconds;
  drawCord();
  return true;
});

/* ---------- pulling it ---------- */

let tugging = false, pressed = null;
export function tug() {
  if (tugging) return;
  prepareClick();
  if (still.matches) return flip();
  tugging = true;
  hold = { x: points.at(-1).x, y: length + 34 };
  wake();
  setTimeout(() => { hold = null; tugging = false; flip(); }, 150);
}
function handAt(event) {
  const box = cord.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
  const part = Math.min(1, (length + 52) / (Math.hypot(x, y) || 1)); // it only stretches so far
  return { x: x * part, y: y * part };
}
knob.addEventListener('pointerdown', (event) => {
  if (event.button || tugging) return;
  event.preventDefault();
  knob.setPointerCapture(event.pointerId);
  pressed = { x: event.clientX, y: event.clientY, far: 0 };
  hold = handAt(event);
  wake();
});
knob.addEventListener('pointermove', (event) => {
  if (!pressed) return;
  pressed.far = Math.max(pressed.far, Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y));
  hold = handAt(event);
  wake();
});
function letGo(event) {
  if (!pressed) return;
  const { far } = pressed, pulled = Math.hypot(hold.x, hold.y) > length + 20;
  pressed = hold = null;
  wake();
  if (event.type === 'pointercancel') return;
  if (far < 6) tug();
  else if (pulled) { prepareClick(); flip(); }
}
knob.addEventListener('pointerup', letGo);
knob.addEventListener('pointercancel', letGo);
knob.addEventListener('click', (event) => { if (event.detail === 0) tug(); }); // from the keyboard

hang();
onResize(hang);
if (!still.matches) { // it's swinging a little when the page opens
  points.forEach((point, n) => { point.px = n * 0.3; });
  restless = 0.7;
  wake();
}
