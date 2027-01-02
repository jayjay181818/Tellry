// The things on the page itself: the sample article, the name to teach, the documents on the desk, the
// toolbar. Each works when it's pressed, and shows itself off while the sentence about it is read.
import { $, $$, redraw, say, state } from './core.js';
import { at, leftOut, mark, relist, sentences, span, whole, words } from './text.js';
import { clip, known } from './sound.js';
import { acts, follow, go, hint, pick, readOnly, show, unshow } from './reader.js';
import { fall } from './desk.js';
import { format, remake, setFormat } from './save.js';

/* ---------- the sample article ---------- */

/** Greys out what Tellry leaves out: the menu (1), then the buttons (2), then the rest (3). */
function sort(step) {
  const left = (query, out) => $(`.sample ${query}`).classList.toggle('left', out);
  left('.topnav', step > 0);
  left('.buttons', step > 1);
  left('.comments', step > 2 && $('#skip-comments').checked);
  left('.note', step > 2 && $('#skip-notes').checked);
}
$('#skip-comments').onchange = $('#skip-notes').onchange = () => {
  relist();
  sort(3);
  remake();
  redraw();
};

/* ---------- starting anywhere, or reading only a few words ---------- */

const sentenceAt = (event) => {
  const s = at[event.target.closest?.('.s')?.dataset.id];
  return s && !leftOut(s) ? s : null;
};
document.addEventListener('pointermove', (event) => {
  if (!state.picking) return;
  const s = sentenceAt(event);
  mark('pick', s ? [whole(s.el)] : []);
});
document.addEventListener('click', (event) => {
  const s = sentenceAt(event);
  if (!s || !(state.picking || event.altKey)) return;
  event.preventDefault();
  pick(false);
  go(s, { force: true });
});
for (const button of $$('[data-do=pick]')) button.onclick = () => { $('#sel-say').textContent = ''; pick(!state.picking); };

/** The words that are selected: [{ s, a, b }, …], from the word a to the word b of each sentence. */
function selected() {
  const selection = getSelection(), found = [];
  if (!selection.rangeCount || selection.isCollapsed) return found;
  const range = selection.getRangeAt(0);
  for (const s of sentences) {
    if (!range.intersectsNode(s.el)) continue;
    const inside = words(s).flatMap((word, n) => (
      range.compareBoundaryPoints(Range.END_TO_START, word) < 0 && range.compareBoundaryPoints(Range.START_TO_END, word) > 0 ? [n] : []));
    if (inside.length) found.push({ s, a: inside[0], b: inside.at(-1) });
  }
  return found;
}
/** Part of a sentence, ready to play. Word times are in hundredths of a second: start, end, start, end… */
function piece(s, a, b) {
  const times = clip(s).words;
  return { s, piece: { a, b }, from: Math.max(0, times[a * 2] / 100 - 0.03), to: b * 2 + 2 >= times.length ? 0 : times[b * 2 + 1] / 100 + 0.03 };
}
async function readSelected(onward) {
  const chosen = selected(), tell = (text) => { $('#sel-say').textContent = text; };
  if (!chosen.length) return tell('Select some words on the white page first.');
  tell('');
  try { await Promise.all(chosen.map(({ s }) => known(s))); } catch { return tell('The voice didn’t load. Check your connection and try again.'); }
  getSelection().removeAllRanges();
  const pieces = chosen.map(({ s, a, b }) => piece(s, a, b));
  if (onward) go(pieces[0].s, { from: pieces[0].from, force: true }); else readOnly(pieces);
}
$('#ctx-sel').onclick = () => readSelected(false);
$('#ctx-here').onclick = () => readSelected(true);
for (const button of $$('.ctx button')) button.onpointerdown = (event) => event.preventDefault(); // pressing it keeps the selection

/* ---------- teaching it a name ---------- */

const ruled = () => $('#names').classList.contains('ruled');
const type = (text) => { $('#rule-say').value = text; };
function rule(on) {
  $('#names').classList.toggle('ruled', on);
  $('.rule').hidden = !on;
  $('#rule-add').textContent = on ? 'Remove rule' : 'Add rule';
  type('Neeve');
}
$('#rule-add').onclick = () => rule(!ruled());
$('#rule-try').onclick = async () => {
  const s = ruled() ? at.n2 : at.n1;
  try { await known(s); } catch { return go(s); } // which says what's wrong
  // “Tellry says Niamh properly”, or the whole of “Computers often get Niamh wrong.”
  readOnly([{ ...(s === at.n2 ? piece(s, 7, 10) : piece(s, 0, words(s).length - 1)), cues: false }]);
};
$('.door').onclick = () => readOnly([{ s: at.v3, piece: { a: 0, b: words(at.v3).length - 1 } }]);

/* ---------- the documents on the desk ---------- */

function turn(over) {
  $('.book').classList.toggle('turned', over);
  $('.book-foot').textContent = over ? 'Page 2 of 2' : 'Page 1 of 2';
}
$('.turn').onclick = () => turn(!$('.book').classList.contains('turned'));

/** Light passes over the photo, and finds the words. */
function scan() {
  const photo = $('.snap'), box = photo.getBoundingClientRect();
  photo.classList.remove('scan');
  void photo.offsetWidth; // so that it starts again
  photo.classList.add('scan');
  $('.boxes').replaceChildren(...[...words(at.m7), ...words(at.m8)].map((word, n) => {
    const { left, top, width, height } = word.getBoundingClientRect(), outline = document.createElement('i');
    Object.assign(outline.style, {
      left: `${left - box.left - 11}px`, top: `${top - box.top - 10}px`, width: `${width + 4}px`, height: `${height + 2}px`, animationDelay: `${0.15 + n * 0.05}s`,
    });
    return outline;
  }));
}
// The dyslexia typeface is only fetched for someone who gets near it.
const near = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  $('.reader').classList.add('near');
  near.disconnect();
}, { rootMargin: '700px' });
near.observe($('.reader'));

/* ---------- where the words go, and the toolbar ---------- */

$('#device-only').onchange = (event) => $('#privacy').classList.toggle('device-only', event.target.checked);
const light = (query, on) => { for (const row of $$(query)) row.classList.toggle('lit', on); };
const pinned = () => $('#pin').getAttribute('aria-pressed') === 'true';
function pin(on) {
  $('#pin').setAttribute('aria-pressed', on);
  $('.pinned').hidden = !on;
}
$('#pin').onclick = () => { pin(!pinned()); say(pinned() ? 'Tellry is pinned to the toolbar.' : 'Tellry isn’t pinned.'); };

/* ---------- what happens while each sentence is read, by the number of the word ---------- */

const pointAt = (...ranges) => () => mark('pick', ranges.map(whole));
const choose = (to) => () => mark('chosen', [span(at.s2, 2, to)]);
const typed = (text) => () => type(text);
/** Larger type can push the sentence under the player. */
const grow = (what) => () => {
  const { cur } = state;
  show(what);
  setTimeout(() => { if (state.cur === cur && state.playing) follow(cur); }, 280);
};
let kept = 'mp3'; // the format that was chosen before this showed off the others
Object.assign(acts, {
  c1: { on: () => sort(0) },
  c2: {
    on: () => sort(0),
    words: {
      4: () => { fall('.sample .topnav'); sort(1); },
      6: () => { fall('.sample .buttons span'); sort(2); },
      9: () => { if ($('#skip-comments').checked) fall('.sample .comments'); sort(3); },
    },
    off: () => sort(3),
  },
  c3: { on: () => sort(3) },
  c4: { on: () => sort(3) },
  s1: {
    words: { 1: () => hint($('#pick')), 5: pointAt(at.s2.el), 7: pointAt(at.s0.el), 9: pointAt(at.s1.el) },
    off: () => mark('pick', []),
  },
  s2: { words: { 2: choose(2), 3: choose(3), 4: choose(4), 6: () => hint($('#ctx-sel')) }, off: () => mark('chosen', []) },
  v4: { words: { 1: () => hint($('.voice-list')) } },
  r1: { on: () => show({ rate: 1 }), off: () => unshow('rate') },
  r2: { on: () => show({ rate: 1.5 }), off: () => unshow('rate') },
  r3: { on: () => show({ rate: 2 }), off: () => unshow('rate') },
  d1: {
    words: { 2: () => show({ sentence: 'pink' }), 3: () => show({ sentence: 'blue' }), 5: () => show({ sentence: 'green' }), 8: () => show({ sentence: 'underline' }) },
    off: () => unshow('sentence'),
  },
  d2: { on: () => show({ words: true }), off: () => unshow('words') },
  d3: { on: () => show({ dim: true }), off: () => unshow('dim') },
  d4: { on: () => show({ ruler: true }), off: () => unshow('ruler') },
  n1: { on: () => rule(false) },
  n2: {
    on: () => { rule(false); type(''); },
    words: { 1: typed('N'), 2: typed('Ne'), 3: typed('Nee'), 4: typed('Neev'), 5: typed('Neeve'), 6: () => hint($('#rule-add')), 7: () => rule(true) },
    off: () => rule(true),
  },
  m3: { on: () => turn(false) },
  m4: { on: () => turn(true) },
  m6: { words: { 2: grow({ face: 'dys' }), 4: grow({ size: 1 }), 7: grow({ lead: true }) }, off: () => unshow('face', 'size', 'lead') },
  m7: { on: scan },
  a1: { on: () => { kept = format(); }, words: { 5: () => setFormat('mp3'), 12: () => setFormat('m4b') }, off: () => setFormat(kept) },
  a2: { words: { 3: () => hint($('.row-length')), 6: () => hint($('.row-cost')) } },
  w1: { on: () => light('.where .here', true), off: () => light('.where .here', false) },
  w2: { on: () => light('.where .away', true), off: () => light('.where .away', false) },
  i2: { on: () => pin(false), words: { 2: () => pin(true) }, off: () => pin(true) },
  f1: { words: { 1: () => hint($('#how-search')) } },
});
