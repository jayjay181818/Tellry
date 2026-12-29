// Saving as audio, and the page drawn as the sound it makes. Nothing is really made: the recordings
// are here already. It shows what Tellry asks, says and does.
import { $, $$, clock, onDraw, onResize, root, spell, state, still } from './core.js';
import { reading, paragraphs } from './text.js';
import { BANDS, PER_SECOND, clip, level, voices } from './sound.js';
import { audio, go, length, onMoment, pauseAfter } from './reader.js';

export const format = () => $('[name=format]:checked').value;
export function setFormat(value) {
  const choice = $(`[name=format][value=${value}]`);
  if (choice.checked) return;
  choice.checked = true;
  remake();
  draw();
}

/* ---------- the panel ---------- */

let making = 0, made = false;
let built = Infinity; // how much of the sound has been made, from 0 to 1, while it's being made

/** Back to before the button was pressed, since something about the file has changed. */
export function remake() {
  cancelAnimationFrame(making);
  making = 0;
  made = false;
  built = Infinity;
  $('.made').hidden = true;
  $('#make').disabled = false;
}
for (const choice of $$('[name=format]')) choice.onchange = () => { remake(); draw(); };

$('#make').onclick = () => {
  const button = $('#make'), box = $('.made'), all = paragraphs.length, lasts = still.matches ? 500 : 3000, start = performance.now();
  remake();
  box.hidden = false;
  button.disabled = true;
  const step = () => {
    built = Math.min(1, (performance.now() - start) / lasts);
    $('i', box).style.width = `${built * 100}%`;
    $('p', box).textContent = `Making paragraph ${Math.min(all, Math.floor(built * all) + 1)} of ${all}…`;
    paint();
    if (built < 1) { making = requestAnimationFrame(step); return; }
    making = 0;
    built = Infinity;
    made = true;
    button.disabled = false;
    const file = { mp3: 'one MP3', mp3s: `${parts.length} numbered MP3s`, m4b: `one M4B with ${parts.length} chapters` }[format()];
    $('p', box).textContent = `Ready: ${clock(length())}, ${file}. In Tellry, you’d save it to your computer now.`;
    draw();
  };
  step();
};

/* ---------- the drawing: in one piece, in numbered pieces, or in one piece with its chapters marked ---------- */

const canvas = $('.wave canvas'), pen = canvas.getContext('2d');
let wave = []; // [how loud, the sentence, the seconds into it], twelve times a second
let parts = []; // where each section starts in it
let loudest = 1, drawnFor = '';

function measure() {
  wave = [];
  parts = [];
  reading.forEach((s, n) => {
    const recording = clip(s), next = reading[n + 1];
    if (s.sec !== reading[n - 1]?.sec) parts.push(wave.length);
    for (let moment = 0; moment * BANDS < recording.levels.length; moment++) {
      let sum = 0;
      for (let band = 0; band < BANDS; band++) sum += level(recording, moment, band);
      wave.push([sum / BANDS, s, moment / PER_SECOND]);
    }
    if (next) for (let moment = 0; moment < pauseAfter(s, next) * PER_SECOND; moment++) wave.push([0, s, recording.seconds]);
  });
  loudest = 0;
  for (let n = 0; n < wave.length - 14; n++) loudest = Math.max(loudest, wave.slice(n, n + 14).reduce((sum, [loud]) => sum + loud, 0) / 14);
}
const gap = () => (format() === 'mp3s' ? 7 : 0);
function placeOf(n, width) {
  const part = Math.max(0, parts.findLastIndex((start) => n >= start));
  return n / wave.length * (width - gap() * (parts.length - 1)) + gap() * part;
}
function paint() {
  const width = canvas.clientWidth, height = canvas.clientHeight, sharp = Math.min(2, devicePixelRatio || 1), kind = format();
  if (!width || !wave.length) return;
  if (canvas.width !== Math.round(width * sharp) || canvas.height !== Math.round(height * sharp)) {
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
  }
  const accent = getComputedStyle(root).getPropertyValue('--accent'), ink = getComputedStyle(canvas).color, top = 16;
  const read = state.cur ? wave.findIndex(([, s, time]) => s === state.cur && time >= audio.currentTime - 0.05) : -1;
  const each = wave.length / ((width - gap() * (parts.length - 1)) / 3); // moments to a bar, one every 3 px
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, width, height);
  parts.forEach((start, n) => {
    const end = parts[n + 1] ?? wave.length;
    for (let from = start; from < end - each / 2; from += each) {
      const some = wave.slice(Math.floor(from), Math.ceil(Math.min(end, from + each)));
      const loud = some.reduce((sum, [much]) => sum + much, 0) / some.length;
      const up = Math.max(0, Math.min(1, (built * 1.12 * wave.length - from) / (wave.length * 0.1))); // it springs up as it's made
      const tall = Math.max(3, Math.min(1, (loud / loudest) ** 1.7 * up * (1 + 0.5 * Math.sin(Math.PI * up))) * (height - top));
      pen.fillStyle = from < read ? accent : ink;
      pen.fillRect(placeOf(from, width), top + (height - top - tall) / 2, 2, tall);
    }
    const x = placeOf(start, width);
    pen.fillStyle = ink;
    if (kind === 'm4b') { // a chapter marker
      pen.beginPath();
      pen.moveTo(x - 1, 0);
      pen.lineTo(x + 9, 0);
      pen.lineTo(x + 4, 8);
      pen.fill();
      pen.globalAlpha = 0.4;
      pen.fillRect(x - 1, 8, 1.5, height - 8);
      pen.globalAlpha = 1;
    }
    if (kind === 'mp3s') {
      pen.font = '700 11.5px "Atkinson Hyperlegible", sans-serif';
      pen.fillText(n + 1, Math.min(x, width - pen.measureText(n + 1).width), 10);
    }
  });
}
canvas.onclick = (event) => {
  if (!wave.length) return;
  const { left, width } = canvas.getBoundingClientRect(), x = event.clientX - left;
  let n = 0;
  while (n < wave.length - 1 && placeOf(n + 1, width) <= x) n++;
  const [, s, time] = wave[n];
  go(s, { from: Math.max(0, Math.min(time, clip(s).seconds - 0.2)), follow: false });
};

function draw() {
  const seconds = length(), kind = format(), one = kind === 'mp3', { name } = voices[state.voice];
  const now = seconds ? `${state.voice} ${reading.length}` : '';
  if (now !== drawnFor) { // another voice, or something else is being left out
    drawnFor = now;
    if (now) measure();
    if (made) remake();
  }
  $('.save-voice').textContent = name;
  $('.save-length').textContent = seconds ? `about ${spell(seconds)}` : '…';
  $('#make').textContent = made ? 'Make it again' : one ? 'Make the MP3' : 'Make audiobook';
  const files = { mp3: 'One file.', mp3s: `${parts.length} files, one for each part.`, m4b: `One file, with its ${parts.length} parts marked.` }[kind];
  $('.wave figcaption').textContent = seconds
    ? `This whole page as sound: ${spell(seconds)}, read by ${name.replace(/^The /, 'the ')}. ${files} Click it to jump.` : 'This whole page as sound.';
  paint();
}
onDraw(draw);
onMoment(() => {
  const { top, bottom } = canvas.getBoundingClientRect();
  if (top < innerHeight && bottom > 0) paint();
});
onResize(paint);
addEventListener('lightchange', () => paint());
