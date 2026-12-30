# Tellry store links

Use the [link sheet](store-links.csv) to copy a Chrome Web Store URL. Pick the channel where the link will appear and the topic of the message. The sheet has seven links per channel, including a general link. Copy the URL without adding any visitor-specific information.

## Link conventions

Use lowercase names with underscores. Keep the same campaign name across channels so it can be compared by source. A campaign describes the message, never a person. For example, the dyslexia support topic uses `tellry_reading_support`. Never add names, audience identifiers, health information, private group names, page URLs, documents, or individual codes. Anyone who sees a link can read its labels.

| Placement | Source | Medium | General link |
| --- | --- | --- | --- |
| GitHub README | `github` | `referral` | [GitHub README link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=github&utm_medium=referral&utm_campaign=tellry_install) |
| Tellry homepage | `website` | `referral` | [Tellry homepage link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=website&utm_medium=referral&utm_campaign=tellry_install) |
| Guide | `docs` | `referral` | [Guide link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=docs&utm_medium=referral&utm_campaign=tellry_install) |
| Reddit | `reddit` | `social` | [Reddit link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=reddit&utm_medium=social&utm_campaign=tellry_install) |
| Discord | `discord` | `social` | [Discord link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=discord&utm_medium=social&utm_campaign=tellry_install) |
| YouTube | `youtube` | `video` | [YouTube link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=youtube&utm_medium=video&utm_campaign=tellry_install) |
| LinkedIn | `linkedin` | `social` | [LinkedIn link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=linkedin&utm_medium=social&utm_campaign=tellry_install) |
| Newsletter | `newsletter` | `email` | [Newsletter link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=newsletter&utm_medium=email&utm_campaign=tellry_install) |
| Blog | `blog` | `referral` | [Blog link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=blog&utm_medium=referral&utm_campaign=tellry_install) |
| Forum | `forum` | `referral` | [Forum link](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=forum&utm_medium=referral&utm_campaign=tellry_install) |

| Message | Campaign | Example link |
| --- | --- | --- |
| Accessibility | `tellry_accessibility` | [Reddit](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=reddit&utm_medium=social&utm_campaign=tellry_accessibility) |
| Dyslexia support | `tellry_reading_support` | [Discord](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=discord&utm_medium=social&utm_campaign=tellry_reading_support) |
| Offline AI voices | `tellry_offline_ai_voices` | [YouTube](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=youtube&utm_medium=video&utm_campaign=tellry_offline_ai_voices) |
| Text-to-speech | `tellry_text_to_speech` | [Reddit](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=reddit&utm_medium=social&utm_campaign=tellry_text_to_speech) |
| Document reading | `tellry_document_reading` | [Discord](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=discord&utm_medium=social&utm_campaign=tellry_document_reading) |
| Audiobook creation | `tellry_audiobook_creation` | [YouTube](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=youtube&utm_medium=video&utm_campaign=tellry_audiobook_creation) |
| Adding Tellry again | `tellry_reinstall` | [Page shown after removing Tellry](https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl?utm_source=website&utm_medium=referral&utm_campaign=tellry_reinstall), its only place |

The guide's links come from `site/guide/contents.json`, where each page has the campaign that suits it. That way the reports can say which part of the guide brought someone, for example the audiobook pages.

## Read the reports

Select the property named `oldghehkhfmajhkcldgidjecopckgjdl` under **Chrome Web Store developer properties**. The [managed integration](https://developer.chrome.com/docs/webstore/google-analytics) measures activity on the listing. No Google tag belongs on the Tellry website or in the extension.

The private **Tellry store acquisition and installs** exploration has four tabs. **Daily traffic** and **Top sources** show sessions by source. **Campaigns and engagement** compares sources and campaigns. **Installs by campaign** counts only events whose name exactly matches `install`. It works independently of the key event setting.

1. In **Reports → Generate leads → Traffic acquisition**, select **Session source / medium** and add **Session campaign** as the second dimension. These fields correspond to `utm_source`, `utm_medium` and `utm_campaign`. Use session dimensions to compare visits. First user dimensions describe the first visit.
2. Use sessions, engaged sessions and engagement rate to compare listing traffic. Filter the Events report to the exact event name `install` to count completed store installs. A listing visit or click alone is insufficient. In **Admin → Events → Recent events**, mark the existing `install` row as a key event when it appears. Never derive it from a page view.
3. Compare the same dates across channels. Divide reported installs by sessions for an installs-per-session ratio. Leave the ratio blank for zero sessions or withheld counts. Direct visits, copied links and missing labels limit attribution. Ignore `tellry_link_check` in campaign comparisons.

Google can take 24–48 hours to finalize attribution. A blank source during that period may still be filled in. De-identification can hide small groups. Event data retention is set to two months. The developer has the fixed Marketer role. Access follows Chrome Web Store publisher membership. Google does not allow linking this property to Google Ads or other services.

The extension sends no reading data, voice selections or usage counts to Google Analytics. See the [privacy policy](../site/privacy.html) for how the extension handles data.
