// How the website's two search boxes match what someone types: “What would you like to do?” on the home
// page (home/tasks.js) and the guide's search (guide/guide.js). It all happens in the visitor's browser,
// and what they type goes nowhere. test/find.test.js has the searches it has to get right.

// Words that say nothing about what's wanted, unless they're all there is.
const SMALL = new Set(('a an and any are as at be been but by can could did do does for from get gets getting had has have having how i if im in into is it its ive just let me my need of on or our '
  + 'please should so some something tellry that the their them then there these thing this those to use used using want was we what when where which who why will with would you your').split(' '));

// Different words for the same thing. If someone types one of a group, any of the others will do.
const SAME = [
  'epub, ebook, e book, novel',
  'pdf, pdfs, acrobat',
  'word file, word document, docx',
  'mp3, mp3s, audio file, sound file, podcast',
  'audiobook, audio book, m4b',
  'offline, without internet, no internet, without wifi, no wifi, no connection, plane, airplane, flight, train',
  'scan, scanned, scanning, ocr, picture, photo, image, screenshot',
  'read aloud, read out, read out loud, read to me, text to speech, tts, narrate',
  'convert, turn, make, save, export, create',
  'audio, mp3',
  'no sound, no audio, no voice, silent, silence, muted, cant hear, cannot hear, hear nothing, not hear, quiet',
  'not reading, wont read, not working, doesnt work, isnt working, wont start, nothing happens, broken',
  'stutter, stuttering, choppy, lag, laggy, gaps, stops and starts, keeps stopping, cuts out',
  'slow to start, takes a long time, loading, takes ages',
  'install, installing, add to chrome, set up, setup, get started, getting started',
  'pronunciation, pronounce, pronounces, pronounced, mispronounce, mispronounced, says wrong, say a word, says a word',
  'cost, costs, price, pricing, pay, paid, charge, charged, fee, how much does it cost, how much is it, bill, spend, spent, spending',
  'free, no cost, without paying',
  'privacy, private, tracking, track, my data, secure, security',
  'dyslexia, dyslexic, opendyslexic, easier to read',
  'language, languages, multilingual, translate, translation, spanish, french, german, italian, portuguese, japanese, korean',
  'highlight, highlighting, highlighted',
  'dark mode, dark, night mode, black background',
  'sleep, asleep, bed, bedtime, night',
  'shortcut, shortcuts, hotkey, hotkeys, keyboard, keybinding, keybindings',
  'speed, faster, slower, quicker, rate, pace',
  'gmail, outlook, email, emails, mail, webmail',
  'chatgpt, chat gpt, claude, gemini, chatbot, ai chat',
  'google doc, google docs, gdoc, gdocs',
  'kindle, amazon',
  'library, bookmark, bookmarks, read later',
  'queue, playlist, several pages, multiple pages, many pages',
  'resume, carry on, continue, left off, where i stopped, pick up',
  'back up, backup, transfer, move to another computer, new computer, new laptop, new pc, sync',
  'key, keys, api key, api keys, apikey',
  'server, self hosted, selfhosted, kokoro fastapi, localai',
  'comment, comments',
  'footnote, footnotes, citation, citations, reference, references',
  'could not open the folder, choose a writable folder, writable folder, cant choose a folder, brave folder',
  'report, bug, feedback, contact',
  'uninstall, remove, delete',
  'update, updates, upgrade, new version, latest version',
  'crash, crashed, crashes, stopped halfway, interrupted',
];

const plain = (text) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/['’‘`]/g, '');
export const words = (text) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** What stays the same in “read” and “reading”, “voice” and “voices”, “stop” and “stopped”. */
export function stem(word) {
  let cut = word;
  if (cut.length > 5 && /(?:ing|ed)$/.test(cut)) {
    cut = cut.replace(/(?:ing|ed)$/, '');
    if (/([^aeiouls])\1$/.test(cut)) cut = cut.slice(0, -1);
  } else if (cut.length > 3 && /[^s]s$/.test(cut)) cut = cut.slice(0, -1);
  return cut.length > 4 ? cut.replace(/e$/, '') : cut;
}

const groups = SAME.map((group) => group.split(', ').map((phrase) => words(phrase).map(stem)));
const within = (all, some, from) => some.every((word, i) => all[from + i] === word);

/** What has to be found: for each thing typed, the ways to say it, each a list of words and its worth. */
function needs(typed) {
  const all = typed.map(stem), list = [];
  const known = (from) => { // the longest thing with other names that starts here
    let best = null;
    for (const group of groups) for (const phrase of group) {
      if (within(all, phrase, from) && phrase.length > (best?.length ?? 0)) best = { length: phrase.length };
    }
    if (best) best.ways = groups.filter((group) => group.some((phrase) => phrase.length === best.length && within(all, phrase, from))).flat();
    return best;
  };
  for (let i = 0; i < all.length;) {
    const other = known(i), size = other?.length ?? 1, own = all.slice(i, i + size), ways = [{ words: own, worth: 1 }];
    if (!other && SMALL.has(typed[i])) { i += 1; continue; }
    for (const way of other?.ways ?? []) if (way.join() !== own.join()) ways.push({ words: way, worth: 0.6 });
    list.push(ways);
    i += size;
  }
  return list.length ? list : all.map((word) => [{ words: [word], worth: 1 }]);
}

/** How many letters have to change to turn one word into the other, or `most` + 1 if it's more than that. */
function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, last[j] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1); // two swapped
    }
    [before, last] = [last, row];
  }
  return last[b.length];
}

/**
 * Makes a search of `entries`: { title, page, text, asked: [other names for it], also: 'more words' }.
 * The search gives back { found: [entry, …], close }, best first. `close` means that nothing has everything
 * typed, and these have the most of it.
 */
export function searcher(entries) {
  const all = entries.map((entry) => {
    const asked = entry.asked ?? [];
    const places = [[[entry.title], 12], [asked, 10], [[entry.also ?? ''], 8], [[entry.page ?? ''], 4], [[entry.text ?? ''], 1]]
      .map(([texts, worth]) => ({ worth, runs: texts.map((text) => words(text).map(stem)) }));
    return { entry, places, names: [entry.title, ...asked].map((name) => words(name).join(' ')) };
  });
  const vocabulary = new Set(all.flatMap(({ places }) => places.flatMap(({ runs }) => runs.flat())));

  /** How well one way of saying something is found in an entry. */
  function worthOf(way, { places }, typing) {
    let best = 0, text = 0;
    for (const { worth, runs } of places) for (const run of runs) {
      let hits = 0, whole = false;
      for (let i = 0; i + way.length <= run.length; i++) {
        // The last word typed can be the start of one, since there may be more to come.
        if (!way.every((word, k) => (typing && k === way.length - 1 ? run[i + k].startsWith(word) : run[i + k] === word))) continue;
        hits += 1;
        whole ||= run[i + way.length - 1] === way.at(-1);
      }
      if (!hits) continue;
      // Being most of a short heading says more than being one word of a long one. Extra words are a list.
      const share = worth > 8 ? 0.6 + 0.8 * Math.min(1, way.length / Math.max(1, run.filter((word) => !SMALL.has(word)).length)) : 1;
      const points = worth * (whole ? 1.5 : 0.8) * share;
      if (worth === 1) text = points + Math.min(hits, 5) * 0.2; else best = Math.max(best, points);
    }
    return best + text;
  }

  return function search(query) {
    const typed = words(query);
    if (!typed.length) return { found: [], close: false };
    const wanted = needs(typed), exact = typed.join(' ');
    const table = wanted.map((ways) => {
      const score = (list) => all.map((one) => Math.max(...list.map(({ words: way, worth }) => worth * worthOf(way, one, worth === 1))));
      let row = score(ways);
      const [{ words: [word], words: { length } }] = ways;
      if (length === 1 && word.length > 3 && !row.some(Boolean)) { // it's nowhere, so perhaps it's misspelt
        const most = word.length > 7 ? 2 : 1;
        let near = [], least = most + 1;
        for (const other of vocabulary) {
          const far = other.length > 3 ? apart(word, other, most) : most + 1;
          if (far < least) { least = far; near = []; }
          if (far === least && far <= most) near.push({ words: [other], worth: 0.5 });
        }
        if (near.length) row = score([...near, ...near.flatMap(({ words: way }) => groups.filter((group) => group.some((phrase) => phrase.length === 1 && phrase[0] === way[0])).flat().map((other) => ({ words: other, worth: 0.3 })))]);
      }
      const has = row.filter(Boolean).length;
      return { row, rare: has ? Math.log(1 + all.length / has) : Math.log(1 + all.length) / 2 }; // a word that’s nowhere says little
    });
    const whole = table.reduce((sum, { rare }) => sum + rare, 0);
    const scored = all.map((one, n) => {
      const points = table.reduce((sum, { row, rare }) => sum + row[n] * rare, 0), missing = table.filter(({ row }) => !row[n]);
      const has = 1 - missing.reduce((sum, { rare }) => sum + rare, 0) / whole;
      const named = one.names.includes(exact) ? 1000 : one.names.some((name) => name.startsWith(exact)) ? 20 : 0;
      return { entry: one.entry, points: points + named, has: named ? 1 : has, all: !missing.length || named === 1000 };
    });
    const full = scored.filter(({ all: every }) => every);
    const some = full.length ? full : scored.filter(({ has }) => has >= 0.45);
    some.sort((a, b) => (full.length ? 0 : b.has - a.has) || b.points - a.points);
    return { found: some.map(({ entry }) => entry), close: !full.length && some.length > 0 };
  };
}

/** A pattern that finds what was typed in a piece of text, to mark it. */
export function pattern(query) {
  const starts = [...new Set(needs(words(query)).flatMap((ways) => ways.flatMap(({ words: way }) => (way.length === 1 ? way : []))))];
  return starts.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${starts.join('|')})[\\p{L}\\p{N}]*`, 'giu') : null;
}
