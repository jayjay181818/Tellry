// Tellry's popup, and the panels beside the page: choosing a voice, the speed, and how it looks.
import { $, $$, chosen, look, middle, onDraw, redraw, root, shown, speed, spell, state } from './core.js';
import { paragraphs, reading } from './text.js';
import { voices } from './sound.js';
import { chooseVoice, go, hear, length, setRate, stop, toggle } from './reader.js';
import { launch } from './desk.js';
import { reveal } from './cord.js';

/* ---------- the popup ---------- */

let queued = false, saved = false;
$('#read').onclick = () => {
  const box = $('#read').getBoundingClientRect();
  go(reading[0], { force: true });
  launch(box);
  $('.now-toggle').focus({ preventScroll: true }); // the Read button has gone
};
$('.now-toggle').onclick = toggle;
$('.now-stop').onclick = () => { stop(); $('#read').focus({ preventScroll: true }); };
$('#queue-add').onclick = () => { queued = true; redraw(); $('#queue-play').focus({ preventScroll: true }); };
$('#queue-play').onclick = () => go(reading[0], { force: true });
$('#site-save').onclick = () => { saved = !saved; redraw(); };

function drawPopup() {
  const { cur, open, playing, loading, problem } = state;
  $('.now').hidden = !open;
  $('.read-actions').hidden = open;
  const doing = problem ? 'Stopped' : loading ? 'Getting the voice' : playing ? 'Reading' : 'Paused';
  $('.now-status').textContent = cur ? `${doing} · sentence ${cur.n + 1} of ${reading.length}` : 'Finished';
  $('.now-para').textContent = cur ? `Paragraph ${cur.para + 1} of ${paragraphs.length}` : '';
  $('.queue-count').textContent = !queued ? 'The queue is empty' : playing ? 'Reading, none after this' : '1 waiting';
  $('#queue-play').disabled = !queued;
  $('#queue-add').disabled = queued;
  $('.site-bar').classList.toggle('active', saved);
  $('.site-label').textContent = saved ? 'Custom for tellry' : 'This site: tellry';
  $('#site-save').textContent = saved ? 'Reset' : 'Save for this site';
}
onDraw(drawPopup);

/* ---------- choosing a voice ---------- */

$('.voice-list').onchange = (event) => chooseVoice(event.target.value);
$('.voice-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-hear]');
  if (!button) return;
  event.preventDefault(); // it's in the voice's label, and hearing a voice isn't choosing it
  hear(button.dataset.hear);
});
$('#voice-search').oninput = (event) => {
  const wanted = event.target.value.toLowerCase().split(/\s+/).filter(Boolean);
  let found = 0;
  for (const row of $$('.voice')) {
    const { name, about } = voices[row.dataset.voice], has = `${name} ${about} ${row.dataset.words}`.toLowerCase().split(/[^a-z]+/);
    row.hidden = !wanted.every((start) => has.some((word) => word.startsWith(start)));
    if (!row.hidden) found += 1;
  }
  $('.voice-list p').hidden = found > 0;
};
function drawVoices() {
  const talking = state.sampled || state.cur?.by, { name, about, tellry } = voices[state.voice];
  for (const row of $$('.voice')) {
    const { voice } = row.dataset, heard = state.sampled === voice, button = $('.btn', row);
    row.classList.toggle('live', voice === talking);
    $('input', row).checked = voice === state.voice;
    button.textContent = heard ? 'Stop' : 'Preview';
    button.setAttribute('aria-label', `${heard ? 'Stop' : 'Preview'} ${voices[voice].name}`);
  }
  $('.door').classList.toggle('live', talking === 'thing');
  $('.voice-name').textContent = name;
  $('.voice-detail').textContent = `Phonon · ${about}`;
  $('.voice-short').textContent = name.replace(/^The /, 'the ');
  $('.voice-full').textContent = tellry;
}
onDraw(drawVoices);

/* ---------- the speed, in the popup and beside its section ---------- */

for (const control of $$('.setting.speed')) {
  $('input', control).oninput = (event) => setRate(Number(event.target.value));
  control.addEventListener('click', (event) => {
    const { rate, by } = event.target.closest('button')?.dataset || {};
    if (rate) setRate(Number(rate)); else if (by) setRate(speed() + by * 0.1);
  });
}
let barsFor = 0;
function drawSpeed() {
  const rate = speed(), page = length();
  for (const control of $$('.setting.speed')) {
    const slider = $('input', control);
    slider.value = rate;
    slider.setAttribute('aria-valuetext', `${rate} times`);
    slider.style.setProperty('--v', `${(rate - 0.5) / 2.5 * 100}%`);
    $('.rate-out', control).textContent = `${rate.toFixed(1)}×`;
    for (const chip of $$('.chip', control)) chip.setAttribute('aria-pressed', Number(chip.dataset.rate) === rate);
  }
  $('.takes').textContent = page ? `This page takes ${spell(page / rate)} at ${rate}×.` : '';
  if (rate === barsFor) return;
  barsFor = rate;
  const rates = [...new Set([1, 1.5, 2, rate])].sort((a, b) => a - b), longest = 600 / rates[0];
  $('.bars').replaceChildren(...rates.map((each) => {
    const row = document.createElement('div'), label = document.createElement('span'), bar = document.createElement('i');
    row.classList.toggle('sel', each === rate);
    label.textContent = `${each}×`;
    bar.textContent = spell(600 / each);
    bar.style.width = `${(600 / each / longest * 100).toFixed(1)}%`;
    row.append(label, bar);
    return row;
  }));
}
onDraw(drawSpeed);

/* ---------- how it looks ---------- */

// The extension's theme colours, and the text that goes with each in light and dark (src/accent-colours.js).
const THEMES = {
  green: ['#4fb56e', '#2c7a44', '#7fd39a'],
  teal: ['#2fb8ac', '#0f766e', '#6fd6cc'],
  blue: ['#5b9ff0', '#1f5fb8', '#8fc0ff'],
  purple: ['#a18bf5', '#5f43c9', '#c0b2ff'],
  pink: ['#f07ab0', '#b3266f', '#ff9fc8'],
  graphite: ['#9aa3ad', '#4b5563', '#c3cad3'],
};
$('#look').addEventListener('change', ({ target }) => {
  const what = target.dataset.set || target.name;
  chosen[what] = target.type === 'checkbox' ? target.checked : target.value;
  delete shown[what];
  if (what === 'theme') reveal(redraw, middle(target.getBoundingClientRect())); else redraw();
});
$('.reader-top').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { face, size } = button.dataset, now = look();
  if (face) chosen.face = face;
  else if (size) chosen.size = Math.max(-2, Math.min(5, now.size + Number(size)));
  else chosen.lead = !now.lead;
  delete shown[face ? 'face' : size ? 'size' : 'lead'];
  redraw();
});
function drawLook() {
  const now = look(), [accent, light, dark] = THEMES[now.theme], reader = $('.reader');
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-text', `light-dark(${light}, ${dark})`);
  $(`[name=sentence][value=${now.sentence}]`).checked = true;
  $(`[name=theme][value=${now.theme}]`).checked = true;
  for (const what of ['words', 'dim', 'ruler']) $(`[data-set=${what}]`).checked = now[what];
  reader.classList.toggle('dys', now.face === 'dys');
  reader.classList.toggle('ser', now.face === 'ser');
  reader.style.setProperty('--size', 1 + now.size * 0.1);
  reader.style.setProperty('--leading', now.lead ? 1.95 : 1.5);
  reader.style.setProperty('--tracking', now.lead ? '0.03em' : '0');
  for (const button of $$('[data-face]')) button.setAttribute('aria-pressed', button.dataset.face === now.face);
  $('[data-lead]').setAttribute('aria-pressed', now.lead);
}
onDraw(drawLook);
