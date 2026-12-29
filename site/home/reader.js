// Reading the page aloud: play, pause, moving about, the sleep timer, and keeping the words in view.
import { $, onDraw, redraw, say, shown, speed, state, still } from './core.js';
import { at, drawWord, mark, paragraphs, reading } from './text.js';
import { address, clip, load, voices } from './sound.js';

export const audio = new Audio(), sample = new Audio();
audio.preload = sample.preload = 'auto';
audio.preservesPitch = true;

/** What a section does while each of its sentences is read (sections.js): { on, off, words: { 3: … } }. */
export const acts = {};
export const pauseAfter = (s, next) => (next.sec !== s.sec ? 0.62 : next.p !== s.p ? 0.42 : 0.2);
/** How long the page takes to read at normal speed. It's 0 until the voice has loaded. */
export const length = () => (reading.every(clip) ? reading.reduce((sum, s, n) => sum + clip(s).seconds + (reading[n + 1] ? pauseAfter(s, reading[n + 1]) : 0), 0) : 0);

let turn = 0; // counts what's been started, so that sound arriving late for something else is ignored
let ready = false; // the sentence's own sound is in `audio`
let gap = 0, frame = 0;
let until = 0; // where in the recording to stop, when only part of a sentence is wanted
let cued = -1; // the last word whose cue has been given
let after = null; // the pieces still to come, when only a selection is being read

/** Reads on from a sentence. `piece` is { a, b } for only some of its words, and `rest` the pieces to
    read after it, and nothing more. `from` and `to` are times in its recording. */
export function go(s, { from = 0, to = 0, piece = null, rest = null, cues = true, follow: move = true, force = false } = {}) {
  if (!s) return finish();
  clearTimeout(gap);
  stopSample();
  $('.first-look')?.classList.add('done');
  if (state.cur) leave(state.cur);
  Object.assign(state, { cur: s, word: -1, piece, waiting: null, playing: true, open: true });
  after = rest;
  until = to;
  cued = !cues ? Infinity : from ? 0 : -1;
  if (cues) acts[s.id]?.on?.();
  begin(from);
  if (move) follow(s, force); else state.away = !seen(s.el);
  redraw();
}
function begin(from = 0) {
  const mine = ++turn, found = address(state.cur);
  const start = (url) => {
    if (mine !== turn) return;
    ready = true;
    state.loading = false;
    audio.src = url;
    audio.defaultPlaybackRate = audio.playbackRate = speed();
    audio.volume = 1;
    if (from) audio.currentTime = from;
    if (state.playing) play();
    loop();
  };
  ready = false;
  state.problem = '';
  state.loading = typeof found !== 'string';
  if (!state.loading) return start(found);
  audio.pause();
  found.then((url) => { start(url); redraw(); }, () => { if (mine === turn) fail('The voice didn’t load. Check your connection, then press Play.'); });
}
function play() {
  audio.play().catch((error) => {
    // An AbortError only means that something else was played instead.
    if (error.name === 'NotAllowedError') { state.playing = false; redraw(); }
  });
}
function fail(problem) {
  ready = false;
  Object.assign(state, { problem, playing: false, loading: false });
  say(problem);
  redraw();
}
audio.onerror = () => { if (state.cur) fail('This browser can’t play these recordings. They work in Chrome.'); };
audio.onended = () => { if (state.playing && state.cur) done(); };

function done() {
  const s = state.cur;
  if (after) return after.length ? readOnly(after) : finish(true);
  const next = reading[s.n + 1], { timer } = state;
  if (!next) {
    if (timer?.mode === 'page') state.timer = null;
    return finish();
  }
  state.waiting = next;
  if ((timer?.mode === 'paragraph' && next.p !== s.p) || (timer?.mode === 'chapter' && next.sec !== s.sec)) {
    state.timer = null;
    state.playing = false;
    audio.pause();
    return redraw();
  }
  gap = setTimeout(() => { if (state.waiting === next && state.playing) go(next); }, pauseAfter(s, next) * 1000 / speed());
}
/** Reads only these pieces: [{ s, from, to, piece }, …]. */
export const readOnly = ([first, ...rest]) => go(first.s, { ...first, rest, force: true });

export function pause() {
  stopSample();
  if (!state.playing) return;
  state.playing = false;
  clearTimeout(gap);
  audio.pause();
  redraw();
}
export function resume() {
  if (!state.cur) return go(reading[0], { force: true });
  stopSample();
  state.playing = true;
  state.away = false;
  if (state.waiting) return go(state.waiting, { force: true });
  follow(state.cur, true);
  if (ready) { audio.playbackRate = speed(); play(); } else if (!state.loading) begin(); // it failed before
  redraw();
  loop();
}
/** Changes the speed, to one decimal place from 0.5 to 3. */
export function setRate(rate) {
  state.rate = Math.round(Math.max(0.5, Math.min(3, rate)) * 10) / 10;
  delete shown.rate;
  audio.playbackRate = state.rate;
  redraw();
}
export const toggle = () => (state.playing ? pause() : resume());
function finish(quiet) {
  turn += 1;
  if (state.cur) leave(state.cur);
  Object.assign(state, { cur: null, word: -1, piece: null, waiting: null, playing: false, loading: false });
  after = null;
  audio.pause();
  if (!quiet) say('That’s the end of the page.');
  redraw();
}
export function stop() {
  clearTimeout(gap);
  Object.assign(state, { open: false, timer: null, problem: '' });
  pick(false);
  finish(true);
}
export function step(by) {
  if (by > 0 && state.waiting) return go(state.waiting, { force: true });
  if (!state.cur) return go(reading.at(by > 0 ? 0 : -1), { force: true });
  go(reading[Math.max(0, Math.min(reading.length - 1, state.cur.n + by))], { force: true });
}
export function stepParagraph(by) {
  const to = paragraphs[state.cur ? state.cur.para + by : 0];
  if (to) go(to.list[0], { force: true });
}
function leave(s) {
  acts[s.id]?.off?.();
  hint(null);
}

/* ---------- moment by moment ---------- */

/** How much of the sentence has been read, from 0 to 1. */
export function fraction() {
  const recording = state.cur && !state.loading && clip(state.cur);
  return !recording ? 0 : state.waiting ? 1 : Math.min(1, audio.currentTime / recording.seconds);
}
const moments = [];
/** Asks for `draw` to be called as the sound plays, with the recording and the time in it (or null in a pause). */
export const onMoment = (draw) => { moments.push(draw); };
function loop() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}
function tick() {
  const { cur, playing, loading, waiting } = state;
  if (!cur || !playing || loading) { for (const draw of moments) draw(null, 0); return; }
  const recording = clip(cur), time = audio.currentTime;
  let word = -1;
  for (let n = 0; n < recording.words.length; n += 2) if (time * 100 >= recording.words[n] - 2) word = n / 2;
  if (word !== state.word) {
    state.word = word;
    for (; cued < word; cued++) acts[cur.id]?.words?.[cued + 1]?.();
    drawWord();
  }
  if (pastTheEnd() || sleepy()) return;
  for (const draw of moments) draw(waiting ? null : recording, time);
  frame = requestAnimationFrame(tick);
}
function pastTheEnd() {
  if (!until || audio.currentTime < until || audio.paused) return false;
  audio.pause();
  done();
  return true;
}
// A tab that's out of sight isn't drawn, but it still keeps time.
audio.ontimeupdate = () => { if (document.hidden && state.playing) pastTheEnd(); };

/* ---------- the sleep timer ---------- */

/** 'paragraph', 'chapter', 'page' or a number of minutes; 'more' for five minutes longer; 'off'. */
export function sleep(mode) {
  const { timer } = state;
  if (mode === 'off') state.timer = null;
  else if (mode === 'more') state.timer = { mode: 'minutes', minutes: (timer?.minutes || 0) + 5, ends: (timer?.ends || Date.now()) + 300_000 };
  else if (Number(mode)) state.timer = { mode: 'minutes', minutes: Number(mode), ends: Date.now() + mode * 60_000 };
  else state.timer = { mode };
  audio.volume = 1;
  redraw();
}
/** Fades the sound over the last five seconds, then stops it. */
function sleepy() {
  const { timer } = state;
  if (timer?.mode !== 'minutes') return false;
  const left = (timer.ends - Date.now()) / 1000;
  audio.volume = Math.max(0, Math.min(1, left / 5));
  if (left > 0) return false;
  state.timer = null;
  pause();
  audio.volume = 1;
  redraw();
  return true;
}
setInterval(() => { if (document.hidden || !state.playing) sleepy(); }, 1000);

/* ---------- hearing a voice before choosing it ---------- */

let asked = 0, choosing = 0; // count the previews and the choices, as turn does for the reading
export function stopSample() {
  asked += 1;
  if (!state.sampled) return;
  state.sampled = null;
  sample.pause();
  redraw();
}
export function hear(voice) {
  const stopping = state.sampled === voice;
  stopSample();
  if (stopping) return;
  pause();
  const mine = ++asked;
  state.sampled = voice;
  Promise.resolve(address(at.p0b, voice)).then((url) => {
    if (mine !== asked) return;
    sample.src = url;
    sample.play().catch(() => { if (mine === asked) stopSample(); });
    redraw();
  }, () => { if (mine === asked) { stopSample(); $('#voice-say').textContent = `${voices[voice].name} didn’t load. Check your connection and try again.`; } });
  $('#voice-say').textContent = '';
  redraw();
}
sample.onended = stopSample;
/** Reads in another voice from now on, starting again at the sentence it had reached. */
export async function chooseVoice(voice) {
  if (voice === state.voice) return;
  const mine = ++choosing;
  try { await load(voice); } catch {
    $('#voice-say').textContent = `${voices[voice].name} didn’t load. Check your connection and try again.`;
    return redraw();
  }
  if (mine !== choosing) return;
  $('#voice-say').textContent = '';
  state.voice = voice;
  if (state.playing) return go(state.waiting || state.cur, { follow: false });
  if (state.cur) { state.word = -1; begin(); }
  if (state.sampled !== voice) hear(voice);
  redraw();
}

/* ---------- keeping the sentence in view, unless someone has scrolled away to look at something ---------- */

let gliding = 0;
const seen = (el) => { const box = el.getBoundingClientRect(); return box.bottom > 20 && box.top < innerHeight - 100; };
const stopGliding = () => { gliding = 0; };
addEventListener('wheel', stopGliding, { passive: true });
addEventListener('touchmove', stopGliding, { passive: true });
addEventListener('scrollend', stopGliding);
addEventListener('scroll', () => {
  if (performance.now() > gliding && state.cur) state.away = !seen(state.cur.el);
}, { passive: true });
export function slide(top) {
  gliding = performance.now() + 1500;
  scrollTo({ top: Math.max(0, top), behavior: still.matches ? 'instant' : 'smooth' });
}
const ABOUT = { c2: '.sample', n2: '.niamh' }; // what these two sentences are about
export function follow(s, force) {
  if (state.away && !force) return;
  state.away = false;
  const top = 26, bottom = innerHeight - 124, y = scrollY;
  const first = reading.find((other) => other.sec === s.sec) || s, heading = first.el.getBoundingClientRect();
  if (first === s && s.sec.id !== 'top') {
    if (heading.top < top - 2 || s.sec.getBoundingClientRect().bottom > bottom) slide(y + heading.top - top);
    return;
  }
  // Keep what the sentence is about in view with it, and the heading too if there's room.
  let box = (s.el.closest('.obj, .sample') || s.el).getBoundingClientRect();
  if (ABOUT[s.id]) box = new DOMRect(box.left, box.top, box.width, $(ABOUT[s.id]).getBoundingClientRect().bottom - box.top);
  if (box.height > bottom - top) box = s.el.getBoundingClientRect();
  if (box.top >= top && box.bottom <= bottom) return;
  if (s.sec.id !== 'top' && !s.el.closest('.obj') && box.top >= heading.top && box.bottom - heading.top <= bottom - top) return slide(y + heading.top - top);
  slide(y + (box.top < top || box.height > bottom - top ? box.top - top - (box.height < 300 ? 70 : 0) : Math.min(box.top - top, box.bottom - bottom + 16)));
}

/* ---------- pointing things out ---------- */

let ringed = [];
/** Rings the control being talked about. */
export function hint(...els) {
  for (const el of ringed) el.classList.remove('ring-on');
  ringed = els.filter(Boolean);
  for (const el of ringed) el.classList.add('ring-on');
}
/** Starts or stops choosing a sentence to read from. */
export function pick(on) {
  state.picking = on;
  if (!on) mark('pick', []);
  if (on) say('Click a sentence to start there. Press Escape to stop choosing.');
  redraw();
}
export const show = (what) => { Object.assign(shown, what); redraw(); };
export const unshow = (...names) => { for (const name of names) delete shown[name]; };
onDraw(() => document.documentElement.classList.toggle('picking', state.picking));
