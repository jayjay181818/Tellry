# Is Tellry being found?

Two free reports answer this. Google Search Console shows what people searched for before they reached the website. The Chrome Web Store's own report shows who then installed Tellry. Neither needs a script on the website or anything in the extension, and neither shows who a person is.

Look once a month. New pages can take weeks to appear in Google, and small numbers jump around, so compare whole months.

## Set up Search Console (once)

1. Add `https://jayjay181818.github.io/Tellry/` as a **URL prefix** property, and choose **HTML file**. The file is already on the website (`site/googlec7f7903c44cfe7d5.html`). It belongs to the account that asked for it, so another account needs its own.
2. Under **Sitemaps**, submit `sitemap.xml`.
3. Under **URL inspection**, paste the home page's address and choose **Request indexing**. Do the same for the four main guides: `documents.html`, `offline.html`, `save-audio.html` and `audiobooks.html`.

## Each month

| Question | Where | What to do about it |
|---|---|---|
| Is Google showing every page? | **Pages** in Search Console | Open a page that's left out to see the reason |
| What do people search for? | **Performance**, then **Queries** | Leave out searches with "tellry" in them, to see who found it without knowing its name |
| Is a page shown but not opened? | **Performance**, then **Pages**, sorted by impressions | Change its `title` or `about` in `contents.json`, then wait a month |
| Do people look for something the guide doesn't cover? | **Queries** | Add it to the guide, and to `test/find.test.js` |
| Which links lead to installs? | The store's report. See [store-links.md](store-links.md#read-the-reports) | Compare `docs` and `website` with the month before |

Search Console and the store's report can't be joined up. If more people open the audiobook guide and installs labelled `docs` / `tellry_audiobook_creation` rise too, that's a good sign, not proof.

## What was changed, and when

Add a line for each change that could affect the numbers.

| Date | Change |
|---|---|
| 30 December 2026 | New titles and descriptions, a picture for each page's shared links, a sitemap, sample files, practice windows, a new search, and store links from every page of the guide |
