// Practice for “Make an MP3”. The file at the end is what Tellry really made of the sample PDF
// (scripts/make-sample-audio.mjs).
import { bar, button, popup, toolbar, walk } from './walk.js';

const quote = (go, below = '') => `<div class="ui save-panel"><h3>Town clock found</h3>
  <dl><div><dt>Voice</dt><dd>Phonon · Imogen (UK F)</dd></div><div><dt>Length</dt><dd>About 2 minutes</dd></div>
  <div><dt>Text</dt><dd>1,678 characters, in 16 parts</dd></div><div><dt>Cost</dt><dd><b>Free</b></dd></div></dl>${below || `<span>${button('Make the MP3', { go, kind: 'primary' })}</span>`}</div>`;

walk({
  after: 'make-an-mp3',
  title: 'Practise making an MP3',
  scenes: [
    { step: 1, say: 'The sample PDF is open in Tellry. Click Tellry’s icon.', draw: toolbar },
    { step: 1, say: 'Choose <b>Save as audio…</b>', draw: () => popup('Save as audio…') },
    { step: 2, say: 'Check the voice, the length and the cost. This voice runs on your computer, so it’s free. When you’re happy, choose <b>Next step</b>.', draw: () => quote(false) },
    { step: 4, say: 'There’s no price to agree to, so step 3 isn’t needed. Press <b>Make the MP3</b>.', draw: () => quote(true) },
    { step: 4, say: 'Tellry is making the file. Keep the tab open until it’s ready.', wait: 2600, draw: () => quote(false, bar('Making the file…', 2600)) },
    { step: 4, say: 'It’s ready. This is the real MP3 that Tellry made, so you can play it or save it.', draw: () => `<div class="ui"><h3>Files</h3><div class="try-made"><span><b>Town clock found</b><span class="sub">Ready: 1 min 47 s, 860 KB.</span></span>
      <a class="btn primary" href="samples/tellry-sample.mp3" download>Save MP3</a></div></div><audio controls preload="none" src="samples/tellry-sample.mp3" aria-label="The sample MP3"></audio>` },
  ],
});
