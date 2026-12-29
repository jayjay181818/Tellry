// The player at the bottom of the page, which is the extension's own (src/player.js) with the parts
// this page needs. Its keyboard shortcuts are the extension's too.
import { $, $$, clock, onDraw, speed, state, view } from './core.js';
import { leftOut, paragraphs, reading } from './text.js';
import { arrived, clip, levels, speaker, voices } from './sound.js';
import { fraction, go, onMoment, pick, setRate, sleep, step, stepParagraph, stop, toggle } from './reader.js';

const player = $('#player'), full = $('.full'), mini = $('.mini'), grip = $('.grip'), sleeper = $('.sleep', player);

/* ---------- a bar for each paragraph, here and in the popup ---------- */

let bars = [], barsFor = null, drawn = '';
function buildBars() {
  barsFor = paragraphs;
  drawn = '';
  bars = $$('.pbar').map((bar) => {
    bar.replaceChildren(...paragraphs.map((paragraph, n) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.flexGrow = paragraph.size;
      button.tabIndex = n ? -1 : 0; // the arrow keys move along the rest
      button.setAttribute('aria-label', `Paragraph ${n + 1} of ${paragraphs.length}`);
      button.innerHTML = '<span><i></i></span>';
      button.onclick = () => go(paragraph.list[0], { force: true });
      return button;
    }));
    bar.onkeydown = (event) => {
      const all = [...bar.children], n = all.indexOf(document.activeElement);
      const to = all[{ ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: all.length - 1 }[event.key]];
      if (!to || event.altKey) return;
      event.preventDefault();
      all[n].tabIndex = -1;
      to.tabIndex = 0;
      to.focus();
    };
    return [...bar.children];
  });
}
function drawProgress() {
  const { cur } = state, done = fraction(), key = `${cur?.id} ${Math.round(done * 50)}`;
  if (key === drawn) return;
  drawn = key;
  paragraphs.forEach((paragraph, n) => {
    let part = 0;
    if (cur && n < cur.para) part = 1;
    if (cur && n === cur.para) {
      let read = 0;
      for (const s of paragraph.list) read += s.el.textContent.length * (s === cur ? done : s.n <= cur.n ? 1 : 0);
      part = read / paragraph.size;
    }
    for (const bar of bars) {
      $('i', bar[n]).style.width = `${part * 100}%`;
      if (cur && n === cur.para) bar[n].setAttribute('aria-current', 'true'); else bar[n].removeAttribute('aria-current');
    }
  });
  $('.ring').style.setProperty('--p', `${cur ? (cur.n + done) / reading.length * 100 : 0}%`);
}
const dancing = $$('.viz i');
onMoment((recording, time) => {
  const loud = recording ? levels(recording, time) : [0, 0, 0, 0, 0];
  dancing.forEach((bar, n) => { bar.style.transform = `scaleY(${(0.17 + 0.83 * loud[n]).toFixed(3)})`; });
  drawProgress();
});

/* ---------- the rest of it ---------- */

function draw() {
  const { cur, open, playing, loading, picking, problem } = state;
  if (barsFor !== paragraphs) buildBars();
  if (open && player.hidden) player.classList.add('arrive');
  player.hidden = !open;
  const label = playing ? 'Pause' : 'Play', drawing = playing ? '#pause' : '#play';
  for (const button of [$('.play', player), $('.ring'), $('.now-toggle')]) {
    if (button.dataset.drawing !== drawing) {
      button.dataset.drawing = drawing;
      button.innerHTML = `<svg class="i f" viewBox="0 0 24 24"><use href="${drawing}"/></svg>`;
    }
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  $('.pos').textContent = `${cur ? cur.n + 1 : 0} / ${reading.length}`;
  $('.para').textContent = `¶ ${cur ? cur.para + 1 : 0} / ${paragraphs.length}`;
  let ready = 0;
  for (const s of cur ? reading.slice(cur.n + 1) : []) {
    if (ready > 60 || !arrived(s)) break;
    ready += clip(s).seconds;
  }
  $('.buffer-time').textContent = cur ? `${clock(Math.min(60, ready))} ready` : '';
  $('.info .text').textContent = problem || (loading ? 'Getting the voice…' : `Phonon · ${voices[speaker(cur)].name}`);
  $('.info').classList.toggle('problem', Boolean(problem));
  $('.prev').setAttribute('aria-disabled', !cur || cur.n <= 0);
  $('.next').setAttribute('aria-disabled', Boolean(cur) && cur.n === reading.length - 1);
  $('.rate').textContent = `${speed().toFixed(1)}×`;
  for (const button of $$('[data-do=pick]')) button.setAttribute('aria-pressed', picking);
  drawSleep();
  drawProgress();
}
onDraw(draw);

function drawSleep() {
  const { timer } = state, left = timer?.ends ? Math.max(0, (timer.ends - Date.now()) / 1000) : 0;
  const status = !timer ? 'Sleep timer' : timer.ends ? `Sleep: ${clock(left)}` : `Sleep: end of ${timer.mode}`;
  $('.sleep-status').textContent = status;
  $('.sleep-bar').classList.toggle('active', Boolean(timer));
  $('.sleep-off').hidden = Boolean(timer);
  $('.sleep-on').hidden = !timer;
  sleeper.classList.toggle('active', Boolean(timer));
  sleeper.setAttribute('aria-label', status);
  $('.sleep-pill').hidden = !timer;
  $('.sleep-pill').textContent = !timer ? '' : !timer.ends ? { paragraph: '¶', chapter: 'Chapter', page: 'Page' }[timer.mode]
    : left > 60 ? `${Math.ceil(left / 60)}m` : `${Math.ceil(left)}s`;
}
setInterval(() => { if (state.timer?.ends) drawSleep(); }, 1000);

$('.play', player).onclick = $('.ring').onclick = toggle;
$('.prev').onclick = () => step(-1);
$('.next').onclick = () => step(1);
$('.slower').onclick = () => setRate(speed() - 0.1);
$('.faster').onclick = () => setRate(speed() + 0.1);
$('.close').onclick = () => { stop(); $('#read').focus({ preventScroll: true }); };
$('.min').onclick = () => shrink(true);
$('.expand').onclick = () => shrink(false);
function shrink(small) {
  closeMenus();
  full.hidden = small;
  mini.hidden = !small;
  player.classList.toggle('small', small);
  if (!place) put('bottom-center');
  $(small ? '.expand' : '.min').focus({ preventScroll: true });
}

/* ---------- its menus ---------- */

const PLACES = { 'bottom-center': 'Bottom centre', 'bottom-left': 'Bottom left', 'bottom-right': 'Bottom right', 'top-right': 'Top right', 'top-left': 'Top left' };
let place = 'bottom-center'; // or nothing, once it's been dragged
function put(where) {
  place = where;
  player.style.cssText = '';
  player.classList.remove('arrive');
  player.classList.toggle('at-top', where.startsWith('top'));
  if (where.startsWith('top')) Object.assign(player.style, { top: '12px', bottom: 'auto' });
  if (where.endsWith('left')) Object.assign(player.style, { left: '12px', translate: 'none' });
  if (where.endsWith('right')) Object.assign(player.style, { left: 'auto', right: '16px', translate: 'none' });
}
const menus = [[$('.place-menu'), grip], [$('.sleep-menu'), sleeper]];
export function closeMenus() {
  for (const [menu, button] of menus) {
    if (menu.contains(document.activeElement)) button.focus({ preventScroll: true });
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
}
function openMenu([menu, button], title, items) {
  const wasOpen = !menu.hidden;
  closeMenus();
  if (wasOpen) return;
  const heading = document.createElement('b');
  heading.textContent = title;
  menu.replaceChildren(heading, ...items.map(({ name, on, does }) => {
    const item = Object.assign(document.createElement('button'), { type: 'button', textContent: name, tabIndex: -1 });
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('aria-checked', Boolean(on));
    item.onclick = () => { does(); closeMenus(); };
    return item;
  }));
  menu.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  ($('[aria-checked=true]', menu) || $('button', menu)).focus({ preventScroll: true });
}
for (const [menu] of menus) menu.onkeydown = (event) => {
  const all = $$('button', menu), n = all.indexOf(document.activeElement);
  const to = { ArrowDown: n + 1, ArrowUp: n - 1 + all.length, Home: 0, End: all.length - 1 }[event.key];
  if (to === undefined && !['Escape', 'Tab'].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (to === undefined) closeMenus(); else all[to % all.length].focus();
};
sleeper.onclick = () => {
  const { timer } = state;
  openMenu(menus[1], 'Sleep timer', [
    ...[15, 30, 45, 60].map((minutes) => ({ name: `${minutes} min`, on: timer?.minutes === minutes, does: () => sleep(minutes) })),
    ...['paragraph', 'chapter', 'page'].map((mode) => ({ name: `End of ${mode}`, on: timer?.mode === mode, does: () => sleep(mode) })),
    ...(timer ? [{ name: 'Cancel timer', does: () => sleep('off') }] : []),
  ]);
};
let dragged = false;
grip.onclick = () => {
  if (!dragged) openMenu(menus[0], 'Position on this site', Object.entries(PLACES).map(([where, name]) => ({ name, on: place === where, does: () => put(where) })));
};
grip.ondblclick = () => put('bottom-center');
document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.menu, .grip, .sleep')) closeMenus(); });

/* ---------- dragging it ---------- */

full.addEventListener('pointerdown', (event) => {
  const control = event.target.closest('button, .menu');
  if (event.button || (control && control !== grip)) return;
  const box = player.getBoundingClientRect(), dx = event.clientX - box.left, dy = event.clientY - box.top;
  let moving = false;
  const move = ({ clientX, clientY }) => {
    if (!moving && Math.hypot(clientX - event.clientX, clientY - event.clientY) < 4) return;
    if (!moving) {
      moving = true;
      place = '';
      closeMenus();
      player.classList.remove('arrive');
      full.classList.add('dragging');
    }
    const { width, height } = view(), inside = (value, most) => Math.max(6, Math.min(most - 6, value));
    const x = inside(clientX - dx, width - box.width), y = inside(clientY - dy, height - box.height);
    player.style.cssText = `left: ${x}px; top: ${y}px; bottom: auto; translate: none`;
    player.classList.toggle('at-top', y < height / 2);
  };
  const end = () => {
    for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, end);
    removeEventListener('pointermove', move);
    full.classList.remove('dragging');
    dragged = moving; // the click that follows isn't one
    setTimeout(() => { dragged = false; });
  };
  addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end);
});
// A smaller window mustn't leave it out of reach.
addEventListener('resize', () => { if (!place) put('bottom-center'); });

/* ---------- the keyboard ---------- */

const KEYS = {
  KeyR: toggle,
  KeyS: stop,
  KeyT: () => { if (state.open && mini.hidden) sleeper.click(); },
  ArrowLeft: () => step(-1),
  ArrowRight: () => step(1),
  ArrowUp: () => setRate(speed() + 0.1),
  ArrowDown: () => setRate(speed() - 0.1),
  BracketLeft: () => stepParagraph(-1),
  BracketRight: () => stepParagraph(1),
};
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (state.picking) pick(false);
    closeMenus();
  }
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || !KEYS[event.code]) return;
  event.preventDefault();
  KEYS[event.code]();
});
