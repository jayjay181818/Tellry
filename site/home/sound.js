// The recordings. Each voice has two files in voices/: when it says each word (.json, about 14 KB), and
// its sentences one after another (.ogg, about 200 KB). Neither is fetched until it's wanted, and a
// sentence can play as soon as its own part of the file is here. docs/website.md says how they're made.
import { $, $$, state } from './core.js';

/** The voices in the list on the page: { reuben: { name, about, tellry }, … }. `tellry` is what the extension calls it. */
export const voices = Object.fromEntries($$('.voice').map((row) => [row.dataset.voice, { name: $('b', row).textContent, about: $('small', row).textContent, tellry: row.dataset.tellry }]));

const held = {}; // by voice: { times, ready, sound }
const file = (name) => `home/voices/${name}`;

/** Fetches when a voice says each word. */
export function load(voice) {
  const own = (held[voice] ??= {});
  own.ready ??= fetch(file(`${voice}.json`)).then((response) => {
    if (!response.ok) throw new Error(`${voice}.json: ${response.status}`);
    return response.json();
  }).then((times) => { own.times = times; }, (error) => { own.ready = null; throw error; });
  return own.ready;
}

/** Fetches a voice's sound, noting how much of it has arrived. */
function listen(voice) {
  const own = held[voice];
  if (own.sound) return own.sound;
  const last = Object.values(own.times).at(-1), size = last.from + last.size;
  const sound = own.sound = { bytes: new Uint8Array(size), got: 0, wants: [], urls: {} };
  const settle = () => { sound.wants = sound.wants.filter(({ upTo, done }) => { if (upTo > sound.got) return true; done(); return false; }); };
  (async () => {
    const response = await fetch(file(`${voice}.ogg`));
    if (!response.ok) throw new Error(`${voice}.ogg: ${response.status}`);
    for (const body = response.body.getReader(); ;) {
      const { done, value } = await body.read();
      if (done) break;
      sound.bytes.set(value, sound.got);
      sound.got += value.length;
      settle();
    }
    if (sound.got < size) throw new Error(`${voice}.ogg stopped at ${sound.got} of ${size}`);
  })().catch((error) => {
    own.sound = null; // so that pressing Play tries again
    for (const { fail } of sound.wants) fail(error);
  });
  return sound;
}

const of = (s) => (s.by ? 'cast' : state.voice); // two sentences are always said by a voice of their own
/** What's known about a sentence's recording: { from, size, seconds, words, levels }, once it's loaded. */
export const clip = (s) => held[of(s)]?.times?.[s.id];
/** Resolves once a sentence's times are known. */
export const known = (s) => load(of(s));
/** Whether its sound is here, ready to play. */
export const arrived = (s) => { const own = held[of(s)], recording = own?.times?.[s.id]; return own?.sound?.got >= recording?.from + recording?.size; };
export const sampleOf = (voice) => held[voice]?.times?.p0b;
export const speaker = (s) => s?.by || state.voice;

/** The address of a sentence's recording. It's a promise of one if the sound isn't here yet. */
export function address(s, voice = of(s)) {
  const own = held[voice];
  if (!own?.times) return load(voice).then(() => address(s, voice));
  const sound = listen(voice), { from, size } = own.times[s.id];
  const make = () => (sound.urls[s.id] ??= URL.createObjectURL(new Blob([sound.bytes.subarray(from, from + size)], { type: 'audio/ogg' })));
  if (sound.got >= from + size) return make();
  return new Promise((done, fail) => { sound.wants.push({ upTo: from + size, done, fail }); }).then(make);
}

/** Fetches the first voice while the page is doing nothing else, so that pressing Read is instant.
    Someone who has asked for less data gets only the times, which the drawing of the sound needs. */
export function fetchEarly(then) {
  const fetchBoth = () => {
    const both = [state.voice, 'cast'];
    Promise.all(both.map(load)).then(() => {
      then();
      if (!navigator.connection?.saveData) both.forEach(listen);
    }, () => {}); // it's asked for again when it's needed, and that says so if it fails
  };
  if (window.requestIdleCallback) requestIdleCallback(fetchBoth, { timeout: 4000 }); else setTimeout(fetchBoth, 1200);
}

// How loud five bands of the voice are, twelve times a second. Each letter is a level.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LEVEL = Object.fromEntries([...LETTERS].map((letter, n) => [letter, n / 63]));
export const BANDS = 5, PER_SECOND = 12;
export const level = (recording, moment, band) => LEVEL[recording.levels[moment * BANDS + band]] || 0;
/** The five levels at a time in seconds, passing smoothly from one moment to the next. */
export function levels(recording, time) {
  const moment = Math.floor(time * PER_SECOND), part = time * PER_SECOND - moment;
  return Array.from({ length: BANDS }, (_, band) => level(recording, moment, band) * (1 - part) + level(recording, moment + 1, band) * part);
}
