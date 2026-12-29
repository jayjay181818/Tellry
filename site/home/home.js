// The home page: a page that Tellry reads aloud, with Tellry's own windows beside it. docs/website.md
// explains how it works and how to change its words, which are recorded.
import { $, middle, redraw, state, still } from './core.js';
import { at, relist } from './text.js';
import { fetchEarly } from './sound.js';
import { go, sleep, slide } from './reader.js';
import { pulse } from './desk.js';
import { tug } from './cord.js';
import './sections.js';
import './windows.js';
import { openTask } from './tasks.js';
import { closeMenus } from './player.js';

/** Goes to a part of the page, and shows its window for a moment. */
function jump(id) {
  if (id === 'light') { // the light switch
    const far = scrollY > 80;
    jump('top');
    return Promise.race([new Promise((there) => { if (far) addEventListener('scrollend', there, { once: true }); else there(); }), wait(1500)]).then(tug);
  }
  const target = document.getElementById(id), panel = id !== 'top' && $('.ui', target);
  state.away = Boolean(state.playing); // so the page stays here, and carries on being read
  slide(id === 'top' ? 0 : scrollY + target.getBoundingClientRect().top - parseFloat(getComputedStyle(target).scrollMarginTop));
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  if (!panel) return;
  panel.classList.add('ring-on');
  wait(1900).then(() => panel.classList.remove('ring-on'));
}
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

document.addEventListener('click', (event) => {
  const control = event.target.closest('[data-to], [data-how], [data-from], [data-sleep]');
  if (!control || event.ctrlKey || event.metaKey || event.shiftKey) return; // a link opening somewhere else
  const { to, how, from, sleep: until } = control.dataset;
  if (to) {
    event.preventDefault();
    if (control.hash && control.hash !== location.hash) history.pushState(null, '', control.hash);
    jump(to);
  } else if (how) {
    const button = openTask(how);
    state.away = Boolean(state.playing);
    slide(scrollY + button.getBoundingClientRect().top - 150);
    button.focus({ preventScroll: true });
  } else if (from) go(at[from], { force: true });
  else {
    sleep(until);
    closeMenus();
  }
});

relist();
redraw();
fetchEarly(redraw);

// The headline sounds once, to show what the desk does.
if (!still.matches) wait(1250).then(() => {
  if (state.cur || state.sampled || scrollY > 200) return;
  const box = at.h1a.el.getBoundingClientRect();
  pulse(box.right, middle(box).y, 0.9);
});
