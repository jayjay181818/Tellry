// The words on the page: its sentences and paragraphs, and the marks Tellry puts on them.
import { $, $$, look, onDraw, onResize, state } from './core.js';

export const sentences = $$('.s').map((el) => ({ el, id: el.dataset.id, by: el.dataset.by, p: el.closest('[data-p]'), sec: el.closest('section') }));
export const at = Object.fromEntries(sentences.map((s) => [s.id, s]));

export const leftOut = (s) => (s.id === 'c7' && $('#skip-comments').checked) || (s.id === 'c6' && $('#skip-notes').checked);
export let reading = []; // the sentences to read, in order
export let paragraphs = [];
/** Lists what's to be read. Each sentence gets its number (n) and its paragraph's (para). */
export function relist() {
  reading = [];
  paragraphs = [];
  for (const s of sentences) {
    if (!leftOut(s)) {
      if (paragraphs.at(-1)?.el !== s.p) paragraphs.push({ el: s.p, list: [], size: 0 });
      const paragraph = paragraphs.at(-1);
      paragraph.list.push(s);
      paragraph.size += s.el.textContent.length;
      reading.push(s);
    }
    // One that's left out takes the numbers of the one before it, so that what comes next is still right.
    Object.assign(s, { n: reading.length - 1, para: paragraphs.length - 1 });
  }
}

export function whole(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range;
}
/** A range for each word of a sentence. */
export function words(s) {
  if (s.words) return s.words;
  const walker = document.createTreeWalker(s.el, NodeFilter.SHOW_TEXT);
  const letters = [];
  for (let node; (node = walker.nextNode());) for (let k = 0; k < node.data.length; k++) letters.push([node, k]);
  s.words = [...letters.map(([node, k]) => node.data[k]).join('').matchAll(/\S+/g)].map((match) => {
    const range = document.createRange(), [end, last] = letters[match.index + match[0].length - 1];
    range.setStart(...letters[match.index]);
    range.setEnd(end, last + 1);
    return range;
  });
  return s.words;
}
export function span(s, a, b) {
  const all = words(s), range = document.createRange();
  range.setStart(all[a].startContainer, all[a].startOffset);
  range.setEnd(all[b].endContainer, all[b].endOffset);
  return range;
}

// The marks are made the way the extension makes them, with its colours (src/reading-display.js).
export const COLOURS = { yellow: [255, 224, 102], green: [185, 240, 201], blue: [201, 226, 255], pink: [255, 209, 227], underline: null };
const LINE = [56, 156, 90];
const CAN = typeof Highlight === 'function' && Boolean(CSS.highlights);
export const paint = {};
const sheet = document.head.appendChild(document.createElement('style'));
if (CAN) {
  ['dim', 'block', 'sentence', 'chosen', 'pick', 'word'].forEach((name, priority) => {
    paint[name] = new Highlight();
    paint[name].priority = priority;
    CSS.highlights.set(`t-${name}`, paint[name]);
  });
}
export function mark(name, ranges) {
  if (CAN) {
    paint[name].clear();
    for (const range of ranges) paint[name].add(range);
  } else if (name === 'sentence') for (const s of sentences) s.el.classList.toggle('on', ranges.length > 0 && s === state.cur);
}

function drawMarks() {
  const { cur, piece } = state, choice = look(), colour = COLOURS[choice.sentence];
  sheet.textContent = (colour
    ? `::highlight(t-sentence) { background-color: rgb(${colour}); color: #111 } ::highlight(t-block) { background-color: rgba(${colour}, .22) } ::highlight(t-word) { text-decoration: underline 2px #111; text-underline-offset: 3px }`
    : `::highlight(t-sentence) { text-decoration: underline 3px rgb(${LINE}); text-underline-offset: 4px } ::highlight(t-word) { background-color: rgba(${LINE}, .25) }`)
    + '::highlight(t-dim) { color: color-mix(in srgb, currentColor 45%, transparent) } ::highlight(t-pick) { background-color: rgba(96, 165, 250, .45) } ::highlight(t-chosen) { background-color: #a8c7fa; color: #111 }';
  mark('sentence', cur ? [piece ? span(cur, piece.a, piece.b) : whole(cur.el)] : []);
  mark('block', cur && colour && !piece ? [whole(cur.p)] : []);
  mark('dim', cur && choice.dim ? sentences.filter((s) => s !== cur).map((s) => whole(s.el)) : []);
  drawWord();
}
export function drawWord() {
  const word = state.cur && look().words && words(state.cur)[state.word];
  mark('word', word ? [word] : []);
  drawRuler();
}
export function drawRuler() {
  const el = $('#ruler'), choice = look(), { cur } = state;
  const line = cur && choice.ruler && (words(cur)[Math.max(0, state.word)] || cur.el).getClientRects()[0];
  el.hidden = !line;
  if (el.hidden) return;
  const colour = COLOURS[choice.sentence], column = cur.p.getBoundingClientRect(), gap = Math.max(2, Math.round(line.height * 0.15));
  el.style.setProperty('--fill', `rgba(${colour || LINE}, .28)`);
  el.style.setProperty('--edge', `rgb(${colour ? colour.map((part) => Math.round(part * 0.62)) : LINE})`);
  el.style.width = `${column.width + 16}px`;
  el.style.height = `${line.height + gap * 2}px`;
  el.style.transform = `translate(${column.left - 8}px, ${line.top + scrollY - gap}px)`;
}
onDraw(drawMarks);
onResize(drawRuler);
