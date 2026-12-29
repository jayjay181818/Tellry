// What the home page's scripts share: short names, what's being read, and what the visitor has chosen.
export const $ = (query, within = document) => within.querySelector(query);
export const $$ = (query, within = document) => [...within.querySelectorAll(query)];
export const root = document.documentElement;

export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const wide = matchMedia('(min-width: 980px)');
export const narrow = matchMedia('(max-width: 619px)');
export const view = () => ({ width: root.clientWidth, height: innerHeight });
/** The middle of something, in the window. */
export const middle = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export function spell(seconds) {
  const all = Math.round(seconds), minutes = Math.floor(all / 60), rest = all % 60;
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} s`].filter(Boolean).join(' ');
}
/** Tells people who use a screen reader. */
export const say = (text) => { $('#said').textContent = text; };

export const state = {
  voice: 'reuben',
  rate: 1,
  open: false, // the player is on the page
  playing: false,
  loading: false, // playing, but the sound hasn't arrived yet
  problem: '', // why it can't play
  cur: null, // the sentence being read
  word: -1, // which of its words
  piece: null, // { a, b }: only these words of it
  waiting: null, // the sentence to come, in the pause before it
  sampled: null, // the voice being previewed
  timer: null, // the sleep timer
  picking: false, // choosing where to start
  away: false, // scrolled off to look at something else
};

/** The visitor's choices, and over them what a section shows off while it's being read. */
export const chosen = { sentence: 'yellow', words: false, dim: false, ruler: false, theme: 'green', face: 'hyper', size: 0, lead: false };
export const shown = {};
export const look = () => ({ ...chosen, ...shown });
export const speed = () => shown.rate ?? state.rate;

const resized = [];
/** Asks for `fit` to be called when the page changes size. */
export const onResize = (fit) => { resized.push(fit); };
new ResizeObserver(() => { for (const fit of resized) fit(); }).observe(root);

const drawings = [];
/** Asks for `draw` to be called whenever any of this changes. */
export const onDraw = (draw) => { drawings.push(draw); };
export const redraw = () => { for (const draw of drawings) draw(); };
