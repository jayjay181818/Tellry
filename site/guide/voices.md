# Choose a voice

Tellry has voices that run on your computer, voices from paid services and the voices your computer already has. Start with a free one and change it whenever you like.

## Pick an engine

An engine is what makes the speech. Open **Settings → Voices** to compare them. Each card shows the price, whether it works offline and how much it downloads.

![Cards for OpenAI, Google Gemini, ElevenLabs, OpenRouter, Kokoro, Phonon, Piper, Supertonic, Kitten TTS, your server and system voices, each with its price, offline use and download size](images/voice-engines.webp "The buttons at the top show only free, offline or cloud engines.")

| Engine | Where it runs | Good for |
|---|---|---|
| Kokoro | Your computer | Natural English. This is the default. |
| Phonon | Your computer | Fast, natural English in 42 voices, some of them storybook characters. |
| Supertonic | Your computer | English, Spanish, French, Portuguese and Korean |
| Piper | Your computer | More languages, with a small download for each voice |
| Kitten TTS | Your computer | The smallest downloads, and up to 16 languages including Japanese |
| System voices | Your computer or online | Starting at once with nothing to download |
| OpenAI, ElevenLabs, Google Gemini, Google Cloud TTS, OpenRouter | Online, with your own key | Their voices, at their prices |
| Your server | A server you run or rent | [Your own speech server](servers.md) |

> [!IMPORTANT]
> Online voices and servers receive the text they read, including emails and chats. Voices that run on your computer don't send it anywhere.

If you use OpenAI, check [whether your model changes on 6 January](keys-and-costs.md#openai-voices-on-6-january-2027). If you use Gemini, see [what to do when Google limits requests](problems.md#gemini-asks-tellry-to-slow-down).

## Google Cloud Text-to-Speech

Tellry starts with a voice that runs on your computer. To use Google Cloud instead, [add a Google Cloud key](keys-and-costs.md#google-cloud-text-to-speech), then choose **Google Cloud TTS** in **Settings → Voices** and allow access to Google.

The starter list includes US and UK English. With your key, Tellry can get more voices from Google. Press **Refresh voices** for the latest list. If that fails, the saved list stays available. Speaking still needs an internet connection.

Choose **Language and region** here to enable a different language. The popup offers voices for that selection. If your model is unavailable in the new language, Tellry asks before switching models. Cancelling keeps your current choice. Refreshing the list leaves your saved voice alone, even if Google stops listing it.

## Pick a voice

1. Click the voice in the popup or in the player.
2. Search by name, accent or language.
3. Stop on a free voice to hear a sample, or press **Preview**.
4. Choose the voice, then **Done**.

![The Choose a voice window with a search box, an accent filter and a list of Kokoro voices, each with a Preview button](images/voice-chooser.webp "Previewing a paid voice can cost a little, so it waits until you press Preview.")

You can change voice while Tellry is reading.

## Use a voice you heard on our website

The voices on [our home page](https://jayjay181818.github.io/Tellry/) are from Phonon. They're free and run on your computer.

1. Open **Settings → Voices** and choose **Phonon**.
2. Under **Voice**, pick the one you liked.

| On the website | In Tellry |
|---|---|
| Reuben | Reuben (UK M) |
| Imogen | Imogen (UK F) |
| Harper | Harper (US F) |
| Russell | Russell (US M) |
| The Snow Queen | The Snow Queen (character) |
| The Thing Under the Stairs | The Thing Under the Stairs (character) |

Phonon downloads 65 MB the first time you use it, and then 0.3 MB for each voice.

## Compare two voices

**Settings → Voices → Compare voices** plays the same passage in two Kokoro, Phonon or Supertonic voices. It doesn't change your own voice.

## Set backup voices

If a voice fails, Tellry can carry on from the same sentence with another one. Add up to three in **Settings → Fallbacks**, in the order to try them.

![The Fallbacks page with the main voice, three empty places for backups and switches for being told or asked first](images/backup-voices.webp "Tellry asks before it sends your reading to a different service, even a free one.")

## Use a voice for one website

Choose a voice and speed while you're on the site, then press **Save for this site** in the popup. You can also add sites in [Settings → Listening](sound.md#set-a-voice-or-speed-for-one-site).
