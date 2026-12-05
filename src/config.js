// Shared constants. Loaded by the service worker, the content script and the popup.
// eslint-disable-next-line no-unused-vars
const YTCTRL_CONFIG = {
  // Lists are refreshed from this folder once a day. The bundled copy is used until then.
  remoteListsUrl: 'https://raw.githubusercontent.com/riverandeye/ytctrl/main/lists/',
  contributeUrl: 'https://github.com/riverandeye/ytctrl/blob/main/CONTRIBUTING.md',
  syncPeriodMinutes: 24 * 60,
};
