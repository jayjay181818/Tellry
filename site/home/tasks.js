// “What would you like to do?”: everything Tellry can do, to search, with the answer beside the list.
// The page has it all as <details>, which work without this.
import { $, $$, narrow, onResize } from './core.js';

const list = $('.tasks'), answer = $('.answer'), beside = answer.parentNode, search = $('#how-search');
const letters = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const tasks = $$('.group', list).flatMap((group) => $$('details', group).map((details) => {
  const { task, where, also } = details.dataset, name = $('summary', details).textContent, button = document.createElement('button');
  Object.assign(button, { type: 'button', textContent: name });
  button.dataset.task = task;
  details.replaceWith(button);
  return {
    task, where, name, button, group, steps: $('ol', details), link: $('a', details),
    has: letters(`${name} ${$('ol', details).textContent} ${also} ${$('h3', group).textContent}`),
  };
}));
const none = document.createElement('p');
none.className = 'none';
none.innerHTML = 'Nothing here matches that. Try a single word, or <a href="guide/">search the guide</a>.';
none.hidden = true;
list.append(none);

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
function filter() {
  const wanted = letters(search.value);
  for (const task of tasks) task.button.hidden = !wanted.every((part) => task.has.some((word) => word.startsWith(part) || (part.length > 3 && word.includes(part))));
  const found = tasks.filter(({ button }) => !button.hidden), groups = new Set(found.map(({ group }) => group));
  for (const group of $$('.group', list)) group.hidden = !groups.has(group);
  list.classList.toggle('many', groups.size > 1);
  none.hidden = found.length > 0;
  answer.hidden = narrow.matches && !found.length;
  if (found.length && !found.includes(current)) choose(found[0]);
}
search.oninput = filter;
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
