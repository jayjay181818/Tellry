# The website

[The website](https://jayjay181818.github.io/Tellry/) is in `site/`. Merging a change to `site/`, `icons/` or `docs/` into `master` publishes it at once (`.github/workflows/pages.yml`).

- **`index.html`** and `home/` are the home page.
- **`guide/`** is the guide, in Markdown. The README's [Development](../README.md#development) section covers it.
- **`privacy.html`** is the privacy policy.
- **`goodbye.html`** opens when someone removes Tellry. See [uninstall-feedback.md](uninstall-feedback.md).
- **`style.css`** and `light.js` are shared by every page.

To look at your changes, run `npm run site:preview` and open <http://localhost:8000>.

## What it promises

The [privacy policy](https://jayjay181818.github.io/Tellry/privacy.html) says the website loads nothing from other sites, sets no cookies and has no analytics. Keep fonts, pictures and scripts in `site/`. `test/website.test.js` fails if a page loads something from elsewhere.

It also checks what the page says about the extension, such as how many voices Phonon has. When a feature changes, check the rest of the page too, because a test can't read a sentence for its meaning.

## How the home page works

The page is text that Tellry's player reads aloud, with copies of Tellry's own windows beside it. While a section is read, the feature it describes happens on the page. The windows are drawn in HTML. The extension's code isn't used, so change them here when the real ones change.

| File in `site/home/` | What it does |
|---|---|
| `text.js` | The sentences and words, and the marks on them |
| `sound.js` | Fetches the recordings |
| `reader.js` | Reads: play, pause, next, speed, sleep timer |
| `player.js` | The floating player |
| `windows.js` | The popup, and the voice, speed and display panels |
| `sections.js` | What each section shows, and which word sets it off (`acts`) |
| `save.js` | The **Save as audio** panel. Nothing is saved |
| `tasks.js` | The list of things to do, made from the `<details>` in `index.html` |
| `desk.js` | The lines on the desk that move with the voice |
| `cord.js` | The cord that switches between light and dark and plays the Clean snap clicks |

Without scripts, the page is still all its words and links. People who ask their computer for less motion get none of the moving parts.

Pulling the cord plays `home/clean-dark.wav` when the light goes out and `home/clean-light.wav` when it comes back on. These short clicks play independently of the voice. Changes from the browser or another tab are silent.

## Changing the words

Each `<span class="s" data-id="…">` in `index.html` was recorded in six voices. If you change one, record it again, or the voice will say something else. Text outside those spans can be changed freely.

The recordings are made with Phonon, on your own computer, for free. You need:

- Windows, with PowerShell 7 and the English (United Kingdom) speech recogniser
- Chrome for Testing, or `CHROME_FOR_TESTING` set to its executable
- ffmpeg, and Python with `numpy` and `soundfile`
- a folder with Phonon's `config.json`, `tokenizer.json`, `model.q8.gguf` and the six voices. If a file is missing, step 2 tells you where to download it.

Then:

1. Change the sentence in `index.html`, and its `shown` in `scripts/site-voices/lines.json`. Add `say` if the voice needs different words, for example `P_D_F` for PDF. An underscore joins words that are one word on the page.
2. Record it, using its `data-id`. `work` is any empty folder outside the repository.

   ```sh
   node scripts/site-voices/record.mjs <model folder> <work> p0a
   pwsh scripts/site-voices/align.ps1 <work>
   python scripts/site-voices/pack.py <work>
   ```

   These speak the sentence, find when each word is said, and add it to `site/home/voices/`. The other sentences stay as they are.
3. Listen to `<work>/cut/`. If a take sounds wrong, record it again with `--seed=8`, or any other number.
4. If something on the page happens on a particular word of that sentence, check its number in `acts` in `sections.js`. The first word is 0.
5. Run `node --test test/website.test.js` and `node scripts/smoke-website.mjs`.

To add a sentence, give it a new `data-id` in both files. To remove one, take it out of both and run step 2 for any other sentence, which drops it from the recordings.

## The voices' files

Each voice has two files in `site/home/voices/`. The `.ogg` holds its sentences one after another. The `.json` says, for each sentence, where it starts in that file and its size in bytes, how long it lasts, when each word starts and ends (in hundredths of a second), and how loud five bands of the voice are, twelve times a second. The two sentences that one voice always says are in `cast`.

The page fetches the first voice when it has nothing else to do, and the others only when someone picks them.
