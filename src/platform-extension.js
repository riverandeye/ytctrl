// Storage and translations for the Chrome extension.
// eslint-disable-next-line no-unused-vars
const YTCTRL_PLATFORM = {
  language: chrome.i18n.getUILanguage().split('-')[0],

  t: (key, ...args) => chrome.i18n.getMessage(key, args) || key,

  async getState() {
    const stored = await chrome.storage.local.get(['settings', 'lists']);
    return { settings: stored.settings, lists: stored.lists };
  },

  async setSettings(settings) {
    await chrome.storage.local.set({ settings });
  },

  onChange(callback) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.settings || changes.lists)) callback();
    });
  },
};
