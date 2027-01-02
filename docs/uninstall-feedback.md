# Asking why people remove Tellry

When someone removes Tellry, Chrome opens [`site/goodbye.html`](../site/goodbye.html). [`src/uninstall-page.js`](../src/uninstall-page.js) gives Chrome its address. Keep the page where it is, because installed versions go on opening it.

## Where answers go

- **The anonymous form** is a Google Form in the account that owns the store listing. Answers are under its **Responses** tab, and Google emails that account about new ones.
- **GitHub** gets posts titled "Why I removed Tellry: …", or a feature request.

## Changing a reason

The reasons are on the page and in the Google Form. A link ticks the choice it names, so the two must match word for word.

1. Change the choice in the form.
2. Change the reason in `goodbye.html`, along with its form link and its GitHub title.
3. Run `node --test test/uninstall.test.js`. It checks the page, but it can't see the form.
4. Open the page's link and check that the form ticks the right choice.

The links fill in two questions by number: `entry.899312487` is the reason and `entry.1395688203` is Tellry's version. To see the numbers for a new question, choose **More → Pre-fill form → Get link** in the form.

## Keeping it anonymous

The page and the [privacy policy](https://jayjay181818.github.io/Tellry/privacy.html#uninstall) promise that nobody is asked who they are. In the form's settings, that means:

- **Collect email addresses** stays on **Do not collect**.
- **Limit to 1 response** stays off, because it makes people sign in.
- **Disable autosave for all respondents** stays on, so Google keeps no draft.
- Every question stays optional, and none asks for contact details.
