// Storage and translations for the userscript. There is no chrome.* API here,
// so settings live in localStorage and the lists are fetched by the page itself.
// YTCTRL_BUNDLED is added by scripts/build-userscript.mjs.
// eslint-disable-next-line no-unused-vars
const YTCTRL_PLATFORM = (() => {
  const SETTINGS_KEY = 'ytctrl:settings';
  const LISTS_KEY = 'ytctrl:lists';
  const listeners = [];
  const language = (navigator.language || 'en').split('-')[0];
  const messages = YTCTRL_BUNDLED.messages[language] || YTCTRL_BUNDLED.messages.en;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (e) {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Storage can be full or blocked. The script then works with defaults.
    }
  }

  const notify = () => listeners.forEach((listener) => listener());

  function storedLists() {
    const lists = read(LISTS_KEY);
    return lists && Array.isArray(lists.channels) && Array.isArray(lists.topics) ? lists : null;
  }

  async function sync(force) {
    const lists = storedLists();
    const age = lists ? Date.now() - lists.updatedAt : Infinity;
    if (!force && age < YTCTRL_CONFIG.syncPeriodMinutes * 60 * 1000) return true;
    try {
      const lists = await ytctrlReadLists(YTCTRL_CONFIG.remoteListsUrl);
      write(LISTS_KEY, { ...lists, source: 'remote', updatedAt: Date.now() });
      notify();
      return true;
    } catch (e) {
      // Offline or the repository is unreachable. The stored or bundled lists stay in use.
      return false;
    }
  }

  // Another tab changed the settings.
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY || event.key === LISTS_KEY) notify();
  });

  return {
    language,
    sync,

    t(key, ...args) {
      const entry = messages[key] || YTCTRL_BUNDLED.messages.en[key];
      if (!entry) return key;
      return entry.message.replace(/\$[A-Za-z_]+\$/g, () => (args.length ? String(args[0]) : ''));
    },

    async getState() {
      return {
        settings: read(SETTINGS_KEY),
        lists: storedLists() || {
          channels: YTCTRL_BUNDLED.channels, topics: YTCTRL_BUNDLED.topics, source: 'bundled', updatedAt: 0,
        },
      };
    },

    async setSettings(settings) {
      write(SETTINGS_KEY, settings);
      notify();
    },

    onChange(callback) {
      listeners.push(callback);
    },
  };
})();
