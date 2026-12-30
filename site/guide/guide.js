// The guide's search and its folding list of pages. The pages work without this file. ../find.js does
// the matching, as it does for the home page.
import { pattern, searcher } from '../find.js';

const contents = document.querySelector('.contents');
const narrow = matchMedia('(max-width: 860px)');
narrow.addEventListener('change', () => { contents.open = !narrow.matches; });

const form = document.querySelector('.search');
const input = form.querySelector('input');
const results = form.querySelector('.results');
const list = results.querySelector('ul');
const found = results.querySelector('.found');
form.hidden = false;

let loading;
/** The search, once what it looks through has been fetched. */
const ready = () => (loading ??= fetch('search.json').then((response) => {
  if (!response.ok) throw new Error(response.status);
  return response.json();
}).then(searcher).catch((error) => { loading = undefined; throw error; }));

// Part of the section's text around the first word found, with the words found marked.
function excerpt(text, looked) {
  const span = document.createElement('span');
  const first = looked ? Math.max(0, text.search(looked)) : 0;
  let from = Math.max(0, first - 50);
  if (from) from = text.indexOf(' ', from) + 1;
  let to = Math.min(text.length, from + 130);
  if (to < text.length) to = text.lastIndexOf(' ', to);
  const part = text.slice(from, to);
  let at = 0;
  if (from) span.append('… ');
  for (const match of looked ? part.matchAll(looked) : []) {
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    span.append(part.slice(at, match.index), mark);
    at = match.index + match[0].length;
  }
  span.append(part.slice(at), to < text.length ? ' …' : '');
  return span;
}

let asked = 0;
async function search() {
  const typed = input.value.trim();
  const mine = ++asked;
  if (!typed) { results.hidden = true; return; }
  let find;
  try { find = await ready(); } catch {
    if (mine !== asked) return;
    list.replaceChildren();
    found.textContent = 'The search didn’t load. Check your connection and type again.';
    results.hidden = false;
    return;
  }
  if (mine !== asked) return;
  const { found: all, close: near } = find(typed), matches = all.slice(0, 10), looked = pattern(typed);
  list.replaceChildren(...matches.map((section) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const name = document.createElement('strong');
    link.href = section.href;
    name.textContent = section.title === section.page ? section.title : `${section.title} · ${section.page}`;
    link.append(name, excerpt(section.text, looked));
    item.append(link);
    return item;
  }));
  found.textContent = !matches.length ? 'Nothing found. Try another word.' : near ? 'Nothing has all of that. These are the closest:'
    : `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`;
  results.hidden = false;
}

const close = () => { results.hidden = true; };
input.addEventListener('focus', () => { ready().catch(() => {}); if (input.value) search(); });
input.addEventListener('input', search);
form.addEventListener('submit', (event) => { event.preventDefault(); list.querySelector('a')?.click(); });
list.addEventListener('click', close);
form.addEventListener('focusout', (event) => { if (event.relatedTarget && !form.contains(event.relatedTarget)) close(); });
document.addEventListener('pointerdown', (event) => { if (!form.contains(event.target)) close(); });
form.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { close(); input.focus(); return; }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const stops = [input, ...list.querySelectorAll('a')];
  const to = stops[stops.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)];
  if (to) { event.preventDefault(); to.focus(); }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  input.focus();
});
