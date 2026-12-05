// Keeps the channel lists in storage. Bundled lists are loaded first, then refreshed from GitHub.
importScripts('config.js', 'lists.js');

async function loadBundled() {
  const topics = await ytctrlReadLists(chrome.runtime.getURL('lists/'));
  await chrome.storage.local.set({ lists: { topics, source: 'bundled', updatedAt: Date.now() } });
}

async function syncRemote() {
  try {
    const topics = await ytctrlReadLists(YTCTRL_CONFIG.remoteListsUrl);
    await chrome.storage.local.set({ lists: { topics, source: 'remote', updatedAt: Date.now() } });
    return true;
  } catch (e) {
    // Offline or the repository is unreachable. The stored lists stay in use.
    return false;
  }
}

async function refresh() {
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
