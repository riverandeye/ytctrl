// Popup: study mode switch, topic checkboxes and the personal allowlist.
const t = (key, ...args) => chrome.i18n.getMessage(key, args) || key;
const $ = (id) => document.getElementById(id);

function readSettings(raw) {
  const settings = raw || {};
  return {
    enabled: settings.enabled !== false,
    topics: settings.topics || {},
    personal: Array.isArray(settings.personal) ? settings.personal : [],
  };
}

async function getSettings() {
  return readSettings((await chrome.storage.local.get('settings')).settings);
}

// Changes run one after another, so two quick clicks cannot overwrite each other.
let pendingUpdate = Promise.resolve();

function update(change) {
  pendingUpdate = pendingUpdate.then(async () => {
    const settings = await getSettings();
    change(settings);
    await chrome.storage.local.set({ settings });
  });
  return pendingUpdate;
}

function topicTitle(topic) {
  const lang = chrome.i18n.getUILanguage().split('-')[0];
  return topic.title[lang] || topic.title.en || topic.id;
}

async function render() {
  const stored = await chrome.storage.local.get(['settings', 'lists']);
  const settings = readSettings(stored.settings);
  const lists = stored.lists || { topics: [] };

  $('enabled').checked = settings.enabled;

  $('topics').replaceChildren(...lists.topics.map((topic) => {
    const item = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = settings.topics[topic.id] !== false;
    box.addEventListener('change', () => update((s) => { s.topics[topic.id] = box.checked; }));
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = String(topic.channels.length);
    label.append(box, topicTitle(topic));
    item.append(label, count);
    return item;
  }));

  $('personal-empty').hidden = settings.personal.length > 0;
  $('personal').replaceChildren(...settings.personal.map((channel) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = channel.name || channel.handle || channel.id;
    name.title = [channel.handle, channel.id].filter(Boolean).join(' ');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = t('remove');
    remove.addEventListener('click', () => update((s) => {
      s.personal = s.personal.filter((c) => c.id !== channel.id || c.handle !== channel.handle);
    }));
    item.append(name, remove);
    return item;
  }));

  $('status').textContent = lists.updatedAt
    ? t('listsUpdated', new Date(lists.updatedAt).toLocaleDateString())
    : '';
}

for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
$('contribute').href = YTCTRL_CONFIG.contributeUrl;
$('enabled').addEventListener('change', (event) => update((s) => { s.enabled = event.target.checked; }));
$('sync').addEventListener('click', async () => {
  $('sync').disabled = true;
  const result = await chrome.runtime.sendMessage({ type: 'sync-now' });
  $('sync').disabled = false;
  if (!result || !result.ok) $('status').textContent = t('syncFailed');
});
chrome.storage.onChanged.addListener(render);
render();
