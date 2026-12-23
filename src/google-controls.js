// The language belongs to Settings. The shared voice picker can only choose
// speakers and models in the configured locale, including for a site override.
import { cloudLanguages, cloudLocale, cloudVoices, chooseCloud, localeName, modelForLanguage } from './google-catalog.js';
import { costText } from './cost.js';
import { fillChoices } from './ui.js';

export function mountGoogle({ $, current, models, changed }) {
  const language = $('#gc-language');
  const note = $('#gc-catalog');

  function render() {
    const voice = current().googlecloud;
    fillChoices(language, cloudLanguages(voice), cloudLocale(voice));
    const listed = cloudVoices(voice).some((item) => item.value === voice.voice);
    note.hidden = listed;
    note.textContent = listed ? '' : 'Saved voice ' + voice.voice + ' is missing from this list. Refresh voices or choose another.';
  }

  language.oninput = () => {
    const locale = language.value;
    const voice = current().googlecloud;
    if (locale === cloudLocale(voice)) return;
    const costs = models.cost?.googlecloud;
    const model = modelForLanguage(locale, voice.model, costs);
    if (!model) return render();
    if (model !== voice.model) {
      const name = models.googlecloud?.[model] || model;
      const price = costText(costs?.[model]) || 'Price unknown. This voice may incur charges outside the spending estimate.';
      if (!confirm('Your current model is unavailable for ' + localeName(locale) + '. Switch to ' + name + '?\n' + price)) {
        return render();
      }
    }
    chooseCloud(voice, locale, model);
    changed();
  };
  return render;
}
