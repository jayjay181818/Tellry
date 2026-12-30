// Practice for “Make the book”. The audiobook at the end is what Tellry really made of the sample book
// (scripts/make-sample-audio.mjs), and these are where its chapters start, in seconds.
import { bar, button, popup, walk } from './walk.js';

const CHAPTERS = [['Ten past four', 0], ['The river', 20.59], ['Behind the library', 38.3]];

const M4B = 'One M4B audiobook with chapter markers';
const formats = (chosen, go) => `<h3>File format</h3><div class="try-formats">${['One MP3', 'Numbered MP3s, one per chapter', M4B].map((name) => {
  const dot = `<i class="${chosen === name ? 'on' : ''}"></i>${name}`;
  return go && name === M4B ? `<button type="button" class="ring-on" data-go>${dot}</button>` : `<span>${dot}</span>`;
}).join('')}</div>`;
const field = (name, value) => `<span class="field"><span>${name}</span><span class="try-field">${value}</span></span>`;
const details = ({ filled = true, folder = '' }) => field('Book title', 'The Clock That Went for a Walk') + field('Author', filled ? 'The Kettleby Courier' : '') + field('Cover (optional, JPEG or PNG up to 2 MB)', filled ? 'cover.jpg' : 'No file chosen') + `<span>${folder}</span>`;
const facts = `<dl><div><dt>Length</dt><dd>About 1 minute</dd></div><div><dt>To make</dt><dd>3 chapters</dd></div><div><dt>Generate</dt><dd>About 1 min</dd></div><div><dt>Disk</dt><dd>About 907 KB</dd></div><div><dt>Cost left</dt><dd><b>Free</b></dd></div></dl>`;
const panel = (inside) => `<div class="ui save-panel">${inside}</div>`;
const chosen = button('Folder · The Clock');

walk({
  after: 'make-the-book',
  title: 'Practise making an audiobook',
  scenes: [
    { step: 1, say: 'The sample book is open in Reader view, and this is the popup. Choose <b>Save as audio…</b>', draw: () => popup('Save as audio…') },
    { step: 2, say: `Choose <b>${M4B}</b>.`, draw: () => panel(formats('One MP3', true)) },
    { step: 3, say: 'Tellry knows the title. Here you’d type the author and add a cover, if you have one. Choose <b>Next step</b> to fill them in.', draw: () => panel(formats(M4B) + details({ filled: false })) },
    { step: 4, say: 'Now say where to put it. Press <b>Choose folder…</b>', draw: () => panel(formats(M4B) + details({ folder: button('Choose folder…', { go: true }) })) },
    { step: 5, say: 'Check the cost, the time and the space. A real book can take hours. When you’re happy, choose <b>Next step</b>.', draw: () => panel(details({ folder: chosen }) + facts) },
    { step: 6, say: 'Press <b>Make audiobook</b>, and keep both tabs open.', draw: () => panel(details({ folder: chosen }) + facts + `<span>${button('Make audiobook', { go: true, kind: 'primary' })}</span>`) },
    { step: 6, say: 'Tellry makes one chapter after another.', wait: 3000, draw: () => panel(details({ folder: chosen }) + facts + bar('Making audiobook…', 3000)) },
    {
      step: 6,
      say: 'It’s ready. This is the real audiobook that Tellry made. Pick a chapter to hear it.',
      draw: () => `<div class="ui try-book"><img src="try/cover.webp" width="120" height="180" alt="The cover: a clock with legs, out for a walk"><div><h3>The Clock That Went for a Walk</h3><span class="sub">The Kettleby Courier</span>
        <div class="try-chapters">${CHAPTERS.map(([name, from], i) => `<button type="button" class="btn" data-from="${from}">${i + 1}. ${name}</button>`).join('')}</div></div></div>
        <audio controls preload="none" src="samples/tellry-sample-book.m4b" aria-label="The sample audiobook"></audio>`,
      act(desk) {
        const audio = desk.querySelector('audio'), chapters = [...desk.querySelectorAll('[data-from]')];
        for (const chapter of chapters) {
          chapter.onclick = () => {
            audio.currentTime = Number(chapter.dataset.from);
            audio.play().catch(() => {}); // its own controls say so
          };
        }
        audio.ontimeupdate = () => {
          const now = audio.paused ? -1 : CHAPTERS.findLastIndex(([, from]) => audio.currentTime >= from - 0.05);
          chapters.forEach((chapter, i) => chapter.setAttribute('aria-pressed', i === now));
        };
      },
    },
  ],
});
