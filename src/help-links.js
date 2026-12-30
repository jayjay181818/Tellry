// Links from Tellry's own pages to the part of the guide on its website that explains them. They're
// ordinary links: nothing is fetched until someone clicks one, and the address is always one of these,
// with nothing in it about what they typed, opened or were reading. test/help-links.test.js checks that
// each leads to a page and a section that are there.
export const GUIDE = 'https://jayjay181818.github.io/Tellry/guide/';

/** The guide's page for each section of the settings page: [where in the guide, what it's called there]. */
export const SECTION_HELP = {
  voices: ['voices.html', 'Choose a voice'],
  fallbacks: ['voices.html#set-backup-voices', 'Set backup voices'],
  reading: ['sound.html#set-the-pace', 'Set the pace'],
  listening: ['sound.html', 'Change how it sounds'],
  display: ['display.html', 'Change how it looks'],
  queue: ['reading.html#queue-several-pages', 'Queue several pages'],
  export: ['save-audio.html', 'Save as audio'],
  keys: ['keys-and-costs.html', 'Keys and costs'],
  shortcuts: ['shortcuts.html', 'Keyboard shortcuts'],
  usage: ['keys-and-costs.html#see-what-youve-used', 'See what you’ve used'],
  backups: ['backups.html', 'Back up and sync'],
};

/** A link to a part of the guide, opened in a new tab. */
export function guideLink(doc, where, words) {
  return Object.assign(doc.createElement('a'), { className: 'guide-link', href: GUIDE + where, target: '_blank', rel: 'noopener', textContent: words });
}

/** Puts a section's link under its heading, unless it's there already. */
export function addSectionHelp(panel, id) {
  const head = panel.querySelector('.panel-head');
  if (!SECTION_HELP[id] || !head || head.querySelector('.guide-link')) return;
  const [where, title] = SECTION_HELP[id];
  head.append(guideLink(panel.ownerDocument, where, `In the guide: ${title}`));
}
