// The guide's practice windows: Tellry's own windows, drawn (../../windows.css), with the thing to press
// next marked, beside the numbered steps they follow. The steps are on the page without this.
//
// Each page that has one is a list of scenes: { step, say, draw, wait, act }. `step` is the numbered step
// it belongs to, `say` what to do now, and `draw` gives its windows, where the one thing that can be
// pressed has data-go. A scene with a `wait` (in ms) goes on by itself. `act(desk)` runs once it's shown,
// and can give back what to do when it's over. Every name on a button is checked by test/guide.test.js.
const still = matchMedia('(prefers-reduced-motion: reduce)');

const LOGO = '<img class="logo" src="../tellry.svg" width="24" height="24" alt="">';
const ICONS = {
  reader: '<path d="M4 5.5h7a2 2 0 0 1 2 2V19a1.5 1.5 0 0 0-1.5-1.5H4zM20 5.5h-5a2 2 0 0 0-2 2V19a1.5 1.5 0 0 1 1.5-1.5H20z"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>',
  file: '<path d="M4 19.5V6a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v11.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/>',
  save: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16"/>',
  region: '<path d="M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v2M16 20h2a2 2 0 0 0 2-2v-2M9 12h6M12 9v6"/>',
};
const icon = (name) => (name ? `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>` : '');

/** One of Tellry's buttons. The one to press is a real button; the others are only drawn. */
export const button = (name, { go = false, kind = '', with: picture } = {}) => (go
  ? `<button type="button" class="btn ${kind} ring-on" data-go>${icon(picture)}${name}</button>` : `<span class="btn ${kind}">${icon(picture)}${name}</span>`);

/** Chrome's toolbar, with Tellry's icon to press. */
export const toolbar = () => `<div class="ui bar-pic"><span class="address"></span><button type="button" class="icon-btn ring-on" data-go aria-label="Tellry’s icon">${LOGO}</button></div>`;

/** The popup, with one of its buttons to press. */
export function popup(press) {
  const tool = (name, picture) => button(name, { go: name === press, kind: 'small', with: picture });
  return `<div class="ui popup"><div class="popup-top"><span class="wordmark">${LOGO} Tellry</span></div>
    <div class="read-actions">${button('Read this page', { kind: 'primary big' })}${button('Start from…')}</div>
    <div class="page-tools">${tool('Open in reader view', 'reader')}${tool('Open a PDF…', 'pdf')}${tool('Open file or text…', 'file')}${tool('Save as audio…', 'save')}${tool('Read screen region (OCR)', 'region')}</div></div>`;
}

/** Reader view, with a document in it. */
export const reader = (inside, { go = false, ready = true } = {}) => `<div class="ui try-reader"><div class="try-bar"><span class="wordmark">${LOGO} Tellry</span>
  <span class="try-actions">${button('Text')}${button('Read aloud', { go, kind: ready ? 'primary' : 'primary off' })}</span></div>${inside}</div>`;

export const bar = (words, wait) => `<div class="made"><span>${words}</span><span class="made-bar"><i style="--wait: ${wait}ms"></i></span></div>`;

/** Puts a practice window after the numbered list that follows a heading. */
export function walk({ after, title, scenes }) {
  let list = document.getElementById(after);
  while (list && list.tagName !== 'OL') list = list.nextElementSibling;
  const figure = document.createElement('figure');
  figure.className = 'try';
  figure.setAttribute('role', 'group');
  figure.setAttribute('aria-label', title);
  figure.innerHTML = `<div class="try-top"><strong>${title}</strong><span class="try-count"></span></div>
    <div class="try-say" role="status"></div><div class="try-desk" tabindex="-1"></div>
    <div class="try-foot"><button type="button" class="button try-next">Next step</button><button type="button" class="try-again">Start again</button></div>`;
  const [count, say, desk, next, again] = ['count', 'say', 'desk', 'next', 'again'].map((name) => figure.querySelector(`.try-${name}`));
  list.after(figure);

  let at = 0, timer = 0, leave = null;
  function show(n) {
    const inside = desk.contains(document.activeElement);
    clearTimeout(timer);
    leave?.();
    at = n;
    const scene = scenes[n], last = n === scenes.length - 1;
    desk.innerHTML = scene.draw();
    say.innerHTML = scene.say;
    count.textContent = last ? 'Done' : `Step ${scene.step} of ${list.children.length}`;
    [...list.children].forEach((item, i) => {
      if (n && !last && i === scene.step - 1) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
    });
    next.hidden = last;
    again.hidden = !n;
    leave = scene.act?.(desk) ?? null;
    // Someone using the keyboard carries on from the next thing to press.
    if (inside) (desk.querySelector('[data-go]') ?? (last || scene.wait ? desk : next)).focus({ preventScroll: true });
    if (scene.wait) timer = setTimeout(() => show(n + 1), still.matches ? 600 : scene.wait);
  }
  desk.addEventListener('click', (event) => { if (event.target.closest('[data-go]')) show(at + 1); });
  next.onclick = () => {
    show(at + 1);
    if (next.hidden) again.focus({ preventScroll: true });
  };
  again.onclick = () => {
    show(0);
    next.focus({ preventScroll: true });
  };

  // The windows are different heights. There's room for the tallest, so that the page below stays still.
  let width = 0;
  new ResizeObserver(() => {
    if (desk.clientWidth === width) return;
    width = desk.clientWidth;
    const trial = desk.cloneNode();
    trial.className += ' try-trial';
    desk.after(trial);
    let tallest = 0;
    for (const { draw } of scenes) {
      trial.innerHTML = draw();
      tallest = Math.max(tallest, trial.scrollHeight);
    }
    trial.remove();
    desk.style.minHeight = `${tallest}px`;
  }).observe(desk);
  show(0);
}

/* ---------- reading aloud, with the home page's recordings ---------- */

let recordings = null;
/** Imogen's recordings of the home page: when each sentence is in the file, and the file. */
const fetchVoice = () => (recordings ??= Promise.all(['json', 'ogg'].map(async (kind) => {
  const response = await fetch(`../home/voices/imogen.${kind}`);
  if (!response.ok) throw new Error(`imogen.${kind}: ${response.status}`);
  return kind === 'json' ? response.json() : response.arrayBuffer();
})).catch((error) => { recordings = null; throw error; }));

export const player = () => `<div class="ui try-player"><button type="button" class="round play" aria-label="Pause"></button><span class="now-text"><b>Imogen</b><span class="sub">Getting the voice</span></span></div>`;
const PLAY = '<svg class="i f" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg class="i f" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';

/** Reads the sentences with data-line in a scene, marking each as Tellry does. */
export function read(desk) {
  const lines = [...desk.querySelectorAll('[data-line]')], control = desk.querySelector('.play'), about = desk.querySelector('.try-player .sub'), audio = new Audio();
  let n = 0, over = false, clips = null;
  const draw = (words) => {
    control.innerHTML = audio.paused ? PLAY : PAUSE;
    control.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
    about.textContent = words ?? (n < lines.length ? `Sentence ${n + 1} of ${lines.length}` : 'Finished');
    lines.forEach((line, i) => line.classList.toggle('on', i === n));
  };
  const start = () => {
    const { from, size } = clips[0][lines[n].dataset.line];
    URL.revokeObjectURL(audio.src);
    audio.src = URL.createObjectURL(new Blob([clips[1].slice(from, from + size)], { type: 'audio/ogg' }));
    audio.play().catch(() => draw());
  };
  const begin = () => fetchVoice().then((got) => {
    if (over) return;
    clips = got;
    start();
  }, () => { if (!over) draw('The voice didn’t load. Press play to try again.'); });
  audio.onplay = audio.onpause = () => draw();
  audio.onerror = () => draw('This browser can’t play the recording. It works in Chrome.');
  audio.onended = () => {
    n += 1;
    draw();
    if (n < lines.length) setTimeout(() => { if (!over) start(); }, 250);
  };
  control.onclick = () => {
    if (!clips) begin();
    else if (n >= lines.length) { n = 0; start(); }
    else if (audio.paused) audio.play(); else audio.pause();
  };
  draw('Getting the voice');
  begin();
  return () => { over = true; audio.pause(); };
}
