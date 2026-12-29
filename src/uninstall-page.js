// The page Chrome opens after someone removes Tellry (site/goodbye.html on the project's website):
// it asks why, and nobody has to answer. Chrome keeps the address with its own record of the
// extension, so it's set as Tellry is installed or updated, and nothing of Tellry's runs, or sends
// anything, as it's removed.
//
// Everyone with the same version has the same address. The version comes after the "#", which
// browsers don't send to a website: the page itself reads it, to fill in a form the person chooses to
// open. Never add anything about the person, their settings or what they read.
//
// Versions already installed keep the address they were given, so the page has to stay at it.

const PAGE = 'https://jayjay181818.github.io/Tellry/goodbye.html';

/** The address Chrome opens once `version` of Tellry is removed. */
export const uninstallPage = (version) => `${PAGE}#${version}`;

/** Gives Chrome that address whenever Tellry is installed, updated or reloaded, for the service worker. */
export function followUninstall(runtime = globalThis.chrome?.runtime) {
  runtime?.onInstalled?.addListener(async () => {
    try {
      await runtime.setUninstallURL(uninstallPage(runtime.getManifest().version));
    } catch (error) {
      console.warn('Tellry: Chrome was not given the page to open once Tellry is removed.', error);
    }
  });
}
