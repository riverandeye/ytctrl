// Keeps the channel lists in storage. Bundled lists are loaded first, then refreshed from GitHub.
importScripts('config.js', 'lists.js');

async function loadBundled() {
  const lists = await ytctrlReadLists(chrome.runtime.getURL('lists/'));
  await chrome.storage.local.set({ lists: { ...lists, source: 'bundled', updatedAt: Date.now() } });
}

async function syncRemote() {
  try {
    const lists = await ytctrlReadLists(YTCTRL_CONFIG.remoteListsUrl);
    await chrome.storage.local.set({ lists: { ...lists, source: 'remote', updatedAt: Date.now() } });
    return true;
  } catch (e) {
    // Offline or the repository is unreachable. The stored lists stay in use.
    return false;
  }
}

// Earlier versions allowed a channel by putting it in one of the user's own topics.
// Topics no longer allow anything, so those channels move to the personal allowlist.
async function migrateSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings || !Array.isArray(settings.custom)) return;
  const personal = Array.isArray(settings.personal) ? settings.personal : [];
  let changed = false;
  for (const topic of settings.custom) {
    for (const channel of (topic && topic.channels) || []) {
      if (personal.some((item) => (channel.id && item.id === channel.id) || item.handle === channel.handle)) continue;
      personal.push(channel);
      changed = true;
    }
  }
  if (changed) await chrome.storage.local.set({ settings: { ...settings, personal } });
}

async function refresh() {
  await migrateSettings();
  await loadBundled();
  await syncRemote();
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('sync', { periodInMinutes: YTCTRL_CONFIG.syncPeriodMinutes });
  refresh();
});

chrome.runtime.onStartup.addListener(() => {
  syncRemote();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'sync') syncRemote();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'sync-now') return false;
  syncRemote().then((ok) => sendResponse({ ok }));
  return true;
});
