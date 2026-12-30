// “What would you like to do?”: everything Tellry can do, to search, with the answer beside the list.
// The page has it all as <details>, which work without this. The guide is searched at the same time, for
// what isn't on the list.
import { $, $$, narrow, onResize } from './core.js';
import { searcher } from '../find.js';

const list = $('.tasks'), answer = $('.answer'), beside = answer.parentNode, search = $('#how-search');

const tasks = $$('.group', list).flatMap((group) => $$('details', group).map((details) => {
  const { task, where, also } = details.dataset, name = $('summary', details).textContent, button = document.createElement('button');
  Object.assign(button, { type: 'button', textContent: name });
  button.dataset.task = task;
  details.replaceWith(button);
  return {
    task, where, name, button, group, steps: $('ol', details), link: $('a', details),
    title: name, page: $('h3', group).textContent, text: $('ol', details).textContent, asked: [], also,
  };
}));
const find = searcher(tasks);
const note = document.createElement('p'), others = document.createElement('div');
note.className = 'found-note';
note.setAttribute('role', 'status');
others.className = 'in-guide';
list.before(note);
list.after(others);

let current = tasks[0];
function choose(task) {
  current = task;
  for (const { button } of tasks) button.setAttribute('aria-pressed', button === task.button);
  const title = document.createElement('h3'), more = document.createElement('p'), go = document.createElement('div');
  title.textContent = task.name;
  more.append(task.link);
  go.className = 'go';
  if (task.where) go.innerHTML = `<button type="button" class="btn primary" data-to="${task.where}">Try it on this page</button>`;
  go.append(more);
  answer.replaceChildren(title, task.steps, go);
  dock();
}
/** On a phone, the answer opens under the question. */
function dock() {
  if (narrow.matches) { if (current.button.nextSibling !== answer) current.button.after(answer); }
  else if (answer.parentNode !== beside) beside.append(answer);
}

/** Shows what matches, with the best of it chosen, and what else the guide has. */
function filter() {
  const typed = search.value.trim(), { found, close } = typed ? find(typed) : { found: tasks, close: false };
  for (const task of tasks) task.button.hidden = !found.includes(task);
  const groups = new Set(found.map(({ group }) => group));
  for (const group of $$('.group', list)) group.hidden = !groups.has(group);
  list.classList.toggle('many', groups.size > 1);
  answer.hidden = narrow.matches && !found.length;
  if (typed && found.length) choose(found[0]);
  const sections = typed && guide ? guide(typed).found.filter(({ href }) => found[0]?.link.getAttribute('href') !== `guide/${href}`).slice(0, 4) : [];
  if (found.length) note.textContent = close ? 'Nothing has all of that. These are the closest.' : '';
  else note.textContent = sections.length ? 'That isn’t on this list, but the guide has something about it.' : 'Nothing matches that. Try a single word.';
  drawGuide(sections);
}
function drawGuide(sections) {
  others.replaceChildren();
  if (!sections.length) return;
  const heading = document.createElement('h3'), links = document.createElement('ul');
  heading.textContent = 'In the guide';
  for (const { title, page, href } of sections) {
    const item = document.createElement('li'), link = document.createElement('a');
    link.href = `guide/${href}`;
    link.textContent = title;
    item.append(link);
    if (page !== title) item.append(` in ${page}`);
    links.append(item);
  }
  others.append(heading, links);
}

let guide = null, asked = false;
/** Fetches what the guide's search looks through, once someone goes to search. The list works without it. */
function fetchGuide() {
  if (asked) return;
  asked = true;
  fetch('guide/search.json').then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
    .then((sections) => { guide = searcher(sections); filter(); }, () => { asked = false; });
}
search.onfocus = fetchGuide;
search.oninput = () => { fetchGuide(); filter(); };
list.addEventListener('click', (event) => {
  const task = tasks.find(({ button }) => button === event.target.closest('[data-task]'));
  if (task) choose(task);
});
/** Shows one task, and gives back its button. */
export function openTask(name) {
  search.value = '';
  filter();
  choose(tasks.find(({ task }) => task === name));
  return current.button;
}
choose(current);
filter();
onResize(dock);
