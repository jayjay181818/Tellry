// Practice for “Download a voice”.
import { bar, button, walk } from './walk.js';

const VOICES = ['Kokoro · Heart (US F) · CPU (current)', 'Phonon · Imogen (UK F)'];
const settings = (inside) => `<div class="ui try-settings"><span class="wordmark"><img class="logo" src="../tellry.svg" width="24" height="24" alt=""> Tellry <span class="sub">Settings</span></span>${inside}</div>`;
const panel = ({ voice = 1, state = 'Not downloaded', ready = false, below = '' }) => settings(`<b>Offline voices</b><span class="sub">Save voices here before going offline.</span>
  <span class="field"><span>Voice or model</span><span class="try-field">${VOICES[voice]}</span></span>
  <span class="try-state"><b class="${ready ? 'ready' : ''}">${state}</b></span>${below}`);

walk({
  after: 'download-a-voice',
  title: 'Practise downloading a voice',
  scenes: [
    { step: 1, say: 'This is <b>Settings → Voices</b>. Choose <b>Offline voices</b>.', draw: () => settings(`<h3>Voices</h3><span class="switch-row">On-device only<i class="try-switch"></i></span><span class="switch-row">Strict offline<i class="try-switch"></i></span>
      <button type="button" class="try-open-row ring-on" data-go>Offline voices</button>`) },
    { step: 2, say: 'Under <b>Voice or model</b>, pick the voice you want.', draw: () => settings(`<b>Offline voices</b><span class="field"><span>Voice or model</span></span>
      <div class="try-options"><span>${VOICES[0]}</span><button type="button" class="ring-on" data-go>${VOICES[1]}</button><span>Piper</span><span>Supertonic</span></div>`) },
    { step: 3, say: 'Press <b>Download now</b>.', draw: () => panel({ below: `<span>${button('Download now', { go: true, kind: 'primary' })}</span>` }) },
    { step: 3, say: 'Keep the tab open while it downloads.', wait: 2600, draw: () => panel({ state: 'Downloading', below: bar('Voice files', 2600) }) },
    { step: 4, say: 'It says <b>Ready offline</b>, so it’s all there. Choose <b>Next step</b>.', draw: () => panel({ state: 'Ready offline', ready: true, below: `<span class="try-row">${button('Use this voice', { kind: 'primary' })}${button('Check files')}</span>` }) },
    { step: 5, say: 'To switch to it, press <b>Use this voice</b>.', draw: () => panel({ state: 'Ready offline', ready: true, below: `<span class="try-row">${button('Use this voice', { go: true, kind: 'primary' })}${button('Check files')}</span>` }) },
    { step: 5, say: 'Done. That voice now reads to you with no internet at all.', draw: () => panel({ state: 'Ready offline', ready: true, below: '<span class="try-done">Phonon · Imogen (UK F) selected.</span>' }) },
  ],
});
