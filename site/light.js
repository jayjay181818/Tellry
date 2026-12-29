// Light or dark, on every page of the website. It runs before the page is drawn, so nobody sees the
// wrong one first. A page follows the browser until the visitor uses the switch. A choice that differs
// from the browser's is kept in this browser (localStorage) for the next page, and is never sent anywhere.
(() => {
  const NAME = 'tellry-light';
  const root = document.documentElement;
  const night = matchMedia('(prefers-color-scheme: dark)');
  let choice = null;
  try { choice = localStorage.getItem(NAME); } catch { /* storage is off, so a choice lasts for one page */ }

  // Scripts that ask are told what was last drawn. Asking night.matches itself can stop its change event.
  const isDark = () => root.classList.contains('dark');
  function draw() {
    const dark = choice === 'dark' || choice === 'light' ? choice === 'dark' : night.matches;
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a3221' : '#4fb56e');
    dispatchEvent(new Event('lightchange'));
  }
  function set(dark) {
    choice = dark === night.matches ? null : dark ? 'dark' : 'light';
    try {
      if (choice) localStorage.setItem(NAME, choice); else localStorage.removeItem(NAME);
    } catch { /* as above */ }
    draw();
  }
  window.light = { get dark() { return isDark(); }, set };

  night.addEventListener('change', draw);
  addEventListener('storage', (event) => { if (event.key === NAME) { choice = event.newValue; draw(); } });
  draw();

  // The switch at the top of every page but the home page, which has a cord to pull (home/cord.js).
  addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('.top nav');
    if (!nav) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'light-switch';
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', 'Dark mode');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    const show = () => button.setAttribute('aria-checked', isDark());
    button.addEventListener('click', () => set(!isDark()));
    addEventListener('lightchange', show);
    show();
    nav.append(button);
  });
})();
