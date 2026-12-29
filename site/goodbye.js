// Chrome opens this page at goodbye.html#4.11.0, with the version of Tellry that was removed. A browser
// doesn't send the part after the "#" to a website. This puts it in the links to the forms that ask for
// the version, so it goes to Google or GitHub only if the person opens one, and they can clear it there.
// The page works without this. Nothing else runs here, and nothing is counted or kept.
const version = /^#(\d+(?:\.\d+){1,3})$/.exec(location.hash)?.[1];
if (version) {
  for (const link of document.querySelectorAll('a[data-version]')) {
    const form = new URL(link.href);
    form.searchParams.set(link.dataset.version, version);
    link.href = form.href;
  }
}
