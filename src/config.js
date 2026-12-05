// Shared constants and helpers. Loaded by the service worker, the content script and the popup.
// eslint-disable-next-line no-unused-vars
const YTCTRL_CONFIG = {
  // Lists are refreshed from this folder once a day. The bundled copy is used until then.
  remoteListsUrl: 'https://raw.githubusercontent.com/riverandeye/ytctrl/main/lists/',
  contributeUrl: 'https://github.com/riverandeye/ytctrl/blob/main/CONTRIBUTING.md',
  syncPeriodMinutes: 24 * 60,
};

// Fills in defaults for stored settings.
// topics: topic ID -> false when the topic is turned off.
// custom: the user's own topics, each { id, title, channels }.
// personal: channels allowed from the block screen without a topic.
// eslint-disable-next-line no-unused-vars
function ytctrlReadSettings(raw) {
  const settings = raw || {};
  return {
    enabled: settings.enabled !== false,
    topics: settings.topics || {},
    custom: (Array.isArray(settings.custom) ? settings.custom : [])
      .filter((topic) => topic && typeof topic.id === 'string' && Array.isArray(topic.channels)),
    personal: Array.isArray(settings.personal) ? settings.personal : [],
  };
}
