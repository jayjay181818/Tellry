// The green desk under the page. It's ruled like a page of text, with a line for each of this page's own
// words, and the lines turn into sound as Tellry speaks. In the dark, a lamp follows the voice.
import { $, $$, middle, onDraw, onResize, root, speed, state, still, view, wide } from './core.js';
import { sentences, words } from './text.js';
import { clip, levels, sampleOf } from './sound.js';
import { audio, sample } from './reader.js';

const desk = $('#desk'), lamp = $('#lamp'), player = $('#player');
const pen = desk.getContext('2d');
const LENGTHS = sentences.flatMap((s) => s.el.textContent.trim().split(/\s+/).map((word) => word.length));
const ROWS = 46; // then they repeat
const BEYOND = 200; // px drawn above and below the window, so that fast scrolling doesn't outrun it

let ruled = [], ruledFor = 0;
function rule(width) {
  const unit = wide.matches ? 8 : 6.2;
  let next = 0;
  ruledFor = width;
  ruled = Array.from({ length: ROWS }, (_, n) => {
    const row = [];
    let x = -((n * 53) % 70);
    while (x < width + 20) {
      const length = unit * (0.6 + LENGTHS[next % LENGTHS.length]);
      next += 1;
      if (next % 19 === 0) { x += unit * 16; continue; } // the gap at the end of a paragraph
      row.push([x, x + length]);
      x += length + unit * 1.7;
    }
    return row;
  });
}

/* ---------- how loud it is, and has been ---------- */

const KEPT = 110; // sixtieths of a second. A sound reaches a line later the further away it is.
const past = [new Float32Array(KEPT), new Float32Array(KEPT)]; // low sounds and high ones
let newest = 0, phase = 0, low = 0, high = 0, kick = 0;

function loudness() {
  const { cur, playing, loading, waiting, sampled } = state;
  let recording, time;
  if (sampled) { if (!sample.paused) [recording, time] = [sampleOf(sampled), sample.currentTime]; }
  else if (cur && playing && !loading && !waiting && !audio.paused) [recording, time] = [clip(cur), audio.currentTime];
  if (!recording) return [0, 0];
  const [a, b, c, d, e] = levels(recording, time);
  return [(a + b + c) / 3, (d + e) / 2];
}
/** Where the voice is: the word being spoken, or the player when that word is out of sight. */
function mouth() {
  const { cur, sampled } = state, { width, height } = view();
  const from = sampled ? $(`.voice[data-voice=${sampled}]`) : cur?.id === 'v3' ? $('.door') : null;
  const box = from ? from.getBoundingClientRect() : cur && (words(cur)[Math.max(0, state.word)] || cur.el).getClientRects()[0];
  if (box?.width && box.bottom > 0 && box.top < height - 90) return middle(box);
  const bars = $(player.classList.contains('small') ? '.ring' : '.viz').getBoundingClientRect();
  return bars.width ? middle(bars) : { x: width / 2, y: height - 60 };
}

/* ---------- drawing ---------- */

const ON_DESK = '.side .cap, .links, .link-line, .say, .how p, .also p, .deskwide > h2, .foot p, .foot nav'; // words with nothing behind them
let from = { x: 0, y: 0 }; // where the sound comes from, in the window
let drawnAt = null; // how far the page was scrolled when the desk was last drawn

function draw() {
  const width = desk.clientWidth, height = desk.clientHeight, sharp = Math.min(2, devicePixelRatio || 1);
  if (!width) return;
  if (width !== ruledFor) rule(width);
  if (desk.width !== Math.round(width * sharp) || desk.height !== Math.round(height * sharp)) {
    desk.width = Math.round(width * sharp);
    desk.height = Math.round(height * sharp);
  }
  drawnAt = scrollY;
  // It lies in the page, so the lines scroll with everything else. `top` is how far down it starts.
  const top = Math.max(0, Math.min(scrollY - BEYOND, document.body.offsetHeight - height)), shift = scrollY - top;
  desk.style.transform = `translateY(${top}px)`;

  const big = wide.matches, gap = big ? 31 : 23, swing = big ? 15 : 11, step = big ? 7 : 5, reach = big ? 620 : 430;
  const slow = big ? 0.062 : 0.085, fast = big ? 0.15 : 0.2;
  const sounding = Math.max(...past[0], ...past[1]) > 0.012;
  const source = { x: from.x, y: from.y + shift };
  const shows = (box) => box.width && box.bottom + shift > 0 && box.top + shift < height;
  const sheets = $$('.sheet').map((el) => el.getBoundingClientRect()).filter(shows)
    .map((box) => [box.left + 4, box.right - 4, box.top + shift + 14, box.bottom + shift - 14]);
  const heard = (x, y) => {
    const far = Math.hypot(x - source.x, y - source.y), late = Math.floor(far / 9);
    if (late > KEPT - 2) return [far, 0, 0];
    const n = (newest - 1 - late + KEPT) % KEPT, faint = 1 / (1 + (far / reach) ** 2);
    return [far, past[0][n] * faint, past[1][n] * faint];
  };
  const paths = Array.from({ length: 8 }, () => new Path2D()); // the louder, the stronger the line
  for (let n = Math.floor((top - 20) / gap); n * gap - top < height + 20; n++) {
    const y = n * gap - top + gap / 2;
    for (const [start, end] of ruled[((n % ROWS) + ROWS) % ROWS]) {
      if (end < 0 || start > width || sheets.some(([left, right, above, below]) => start > left && end < right && y > above && y < below)) continue;
      if (!sounding) {
        paths[0].moveTo(start, y);
        paths[0].lineTo(end, y);
        continue;
      }
      const [, bass, treble] = heard((start + end) / 2, y), much = Math.min(1, bass * 1.15 + treble * 0.7);
      const path = paths[Math.min(7, Math.round(much * 9))], stop = end + Math.min(1, much * 2.6) * (big ? 14 : 11);
      for (let x = start; ; x = Math.min(stop, x + step)) {
        const [far, bassHere, trebleHere] = heard(x, y);
        const at = y + swing * (bassHere * 1.25 * Math.sin(far * slow - phase) + trebleHere * 0.8 * Math.sin(far * fast - phase * 1.7));
        if (x === start) path.moveTo(x, at); else path.lineTo(x, at);
        if (x >= stop) break;
      }
    }
  }
  const { dark } = window.light;
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, width, height);
  pen.lineCap = pen.lineJoin = 'round';
  pen.lineWidth = big ? 3 : 2.4;
  pen.strokeStyle = dark ? getComputedStyle(root).getPropertyValue('--accent') : '#0d2a17';
  paths.forEach((path, n) => {
    pen.globalAlpha = dark ? 0.13 + n * 0.115 : 0.1 + n * 0.075;
    pen.stroke(path);
  });
  pen.globalAlpha = 1;
  // The lines stop short of any words lying on the desk.
  pen.globalCompositeOperation = 'destination-out';
  for (const el of $$(ON_DESK)) {
    if (!shows(el.getBoundingClientRect())) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    pen.beginPath();
    for (const box of range.getClientRects()) if (box.width > 2) pen.roundRect(box.left - 9, box.top + shift - 4, box.width + 18, box.height + 8, 8);
    pen.fill();
  }
  pen.globalCompositeOperation = 'source-over';
}

/* ---------- moment by moment, only while something moves ---------- */

const others = [];
/** Asks for `move(seconds)` to be called on each frame for as long as it returns true. */
export const onBeat = (move) => { others.push(move); };
let beating = 0, last = 0, lit = false, glow = { x: 0, y: 0 };

export function wake() {
  if (!beating) beating = requestAnimationFrame(beat);
}
function beat(now) {
  beating = 0;
  const seconds = Math.min(0.05, (now - last) / 1000 || 0.016), frames = seconds * 60, moving = !still.matches;
  last = now;
  const talking = moving && ((state.playing && Boolean(state.cur)) || Boolean(state.sampled));
  root.classList.toggle('voiced', talking);
  const toward = (is, to, up, down) => is + (to - is) * (1 - (1 - (to > is ? up : down)) ** frames);
  const [bass, treble] = moving ? loudness() : [0, 0];
  low = toward(low, bass, 0.55, 0.2);
  high = toward(high, treble, 0.6, 0.25);
  kick *= 0.9 ** frames;
  for (let n = Math.max(1, Math.round(frames)); n--;) {
    past[0][newest] = Math.min(1.1, low + kick);
    past[1][newest] = Math.min(1, high + kick * 0.4);
    newest = (newest + 1) % KEPT;
  }
  phase += seconds * 13 * Math.sqrt(speed());
  if (talking) {
    const voice = mouth(), part = 1 - Math.exp(-seconds * 9);
    if (!lit) glow = { ...voice };
    for (const point of [from, glow]) {
      point.x += (voice.x - point.x) * part;
      point.y += (voice.y - point.y) * part;
    }
    lamp.style.transform = `translate(${glow.x.toFixed(1)}px, ${glow.y.toFixed(1)}px) scale(${(1 + low * 0.22).toFixed(3)})`;
  }
  lit = talking;
  let more = talking;
  for (const move of others) more = move(seconds) || more;
  draw();
  if (more || Math.max(...past[0]) > 0.012) wake();
}
/** Sends one ripple out from a point in the window. */
export function pulse(x, y, much = 1) {
  if (still.matches) return;
  from = { x, y };
  kick = much;
  wake();
}
addEventListener('scroll', () => { if (drawnAt === null || Math.abs(scrollY - drawnAt) > BEYOND / 2) wake(); }, { passive: true });
addEventListener('scrollend', wake);
addEventListener('lightchange', wake);
onDraw(wake);
onResize(wake);

/* ---------- things that fly ---------- */

/** The Read button becomes the player. `box` is where the button was. */
export function launch(box) {
  const full = $('.full'), { width, height } = view();
  if (still.matches || full.hidden || !box.width || box.bottom < 0 || box.top > height || box.left > width) return;
  player.classList.remove('arrive');
  const shape = (of) => ({ left: `${of.left}px`, top: `${of.top}px`, width: `${of.width}px`, height: `${of.height}px` });
  const start = shape(box), end = shape(full.getBoundingClientRect()), ghost = document.createElement('div');
  ghost.style.boxShadow = '0 0 0 1px var(--chip-line), 0 16px 40px rgb(0 0 0 / 0.3)';
  $('#fx').append(ghost);
  ghost.animate([
    { ...start, borderRadius: '11px', easing: 'cubic-bezier(0.5, 0, 0.15, 1)' },
    { ...end, borderRadius: '20px', offset: 0.8 },
    { ...end, borderRadius: '20px' },
  ], { duration: 660 }).onfinish = () => ghost.remove();
  ghost.animate([
    { background: 'var(--solid)' },
    { background: 'var(--solid)', offset: 0.4 },
    { background: 'var(--win)', opacity: 1, offset: 0.84 },
    { background: 'var(--win)', opacity: 0 },
  ], { duration: 660 });
  player.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], { duration: 560 });
  const { x, y } = middle(box);
  pulse(x, y);
}

/** What Tellry leaves out falls off the page, bounces on the player if it's in the way, and drops out of sight. */
export function fall(query) {
  if (still.matches || state.away) return;
  const { height } = view(), ledge = player.hidden ? null : player.getBoundingClientRect(), bits = [];
  for (const el of $$(query)) {
    if (el.matches('.buttons span')) { bits.push({ el, text: el.textContent, box: el.getBoundingClientRect(), button: true }); continue; }
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) for (const match of node.data.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      bits.push({ el: node.parentElement, text: match[0], box: range.getBoundingClientRect() });
    }
  }
  bits.forEach(({ el, text, box, button }, n) => {
    if (!box.width || box.bottom < 0 || box.top > height) return;
    const copy = document.createElement('span'), { font, padding } = getComputedStyle(el);
    copy.textContent = text;
    copy.style.font = font;
    if (button) Object.assign(copy.style, { border: '1px solid currentColor', borderRadius: '6px', padding, background: 'var(--paper)' });
    $('#fx').append(copy);
    copy.animate(tumble(box, ledge, height), { duration: tumble.ms, delay: n * 22, fill: 'both' }).onfinish = () => copy.remove();
  });
}
function tumble(box, ledge, height) {
  const floor = ledge ? ledge.top - box.height + 3 : Infinity, way = Math.random() < 0.5 ? -1 : 1, frames = [];
  let { left: x, top: y } = box, turn = 0, bounces = 0;
  let across = (Math.random() - 0.4) * 260, down = -150 - Math.random() * 190, spin = (Math.random() - 0.5) * 420;
  for (let n = 0; n < 210 && y < height + 60; n++) {
    if (n % 2 === 0) frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)` });
    down += 2300 / 60;
    x += across / 60;
    y += down / 60;
    turn += spin / 60;
    const over = ledge && x + box.width / 2 > ledge.left && x + box.width / 2 < ledge.right;
    if (!over || y < floor || y > floor + 60 || down <= 0) continue;
    y = floor;
    bounces += 1;
    if (bounces < 3) {
      down *= -0.44;
      spin *= -0.7;
      across += way * 70;
    } else { // slide off the end
      down = 0;
      turn *= 0.8;
      spin *= 0.5;
      across += (way * 420 - across) * 0.09;
    }
  }
  tumble.ms = frames.length * 1000 / 30;
  return frames;
}
