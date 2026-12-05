// The settings view. It has two separate parts.
// Home topics choose the rows on the home page and block nothing.
// Allowed channels are the shared allowlist plus the user's own channels, and decide what is blocked.
// The extension shows it in the popup and the userscript shows it in its panel.

// eslint-disable-next-line no-unused-vars
function ytctrlRenderSettings(root, platform) {
  const t = platform.t;
  const openTopics = new Set();
  // Channel IDs on the shared allowlist, refreshed on every render.
  let sharedIds = new Set();
  let notice = '';
  // Changes run one after another, so two quick clicks cannot overwrite each other.
  let pendingUpdate = Promise.resolve();

  function update(change) {
    pendingUpdate = pendingUpdate.then(async () => {
      const settings = ytctrlReadSettings((await platform.getState()).settings);
      change(settings);
      await platform.setSettings(settings);
    });
    return pendingUpdate;
  }

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props || {});
    node.append(...children);
    return node;
  }

  function checkbox(checked, onChange) {
    const box = el('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => onChange(box.checked));
    return box;
  }

  function button(label, onClick, className) {
    const node = el('button', { type: 'button', className: className || '' }, label);
    node.addEventListener('click', onClick);
    return node;
  }

  // A text field with an Add button. Enter also submits.
  function addForm(placeholder, onSubmit) {
    const input = el('input', { type: 'text', placeholder });
    const submit = () => {
      const text = input.value.trim();
      if (text) onSubmit(text);
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') submit();
    });
    return el('div', { className: 'ytctrl-ui-form' }, input, button(t('add'), submit));
  }

  function channelRow(channel, onRemove) {
    const name = el('span', { className: 'ytctrl-ui-name' }, channel.name || channel.handle || channel.id);
    name.title = [channel.handle, channel.id].filter(Boolean).join(' ');
    return el('li', { className: 'ytctrl-ui-channel' }, name, button(t('remove'), onRemove));
  }

  const sameChannel = (a, b) => (a.id && a.id === b.id) || (!a.id && a.handle === b.handle);

  async function addChannel(topicId, text) {
    notice = t('lookingUp');
    render();
    let channel = null;
    try {
      channel = await ytctrlResolveChannel(text);
    } catch (e) {
      // Shown as not found.
    }
    notice = channel ? '' : t('channelNotFound');
    if (!channel) return render();
    return update((settings) => {
      // A channel must be allowed before it can be in a topic.
      const shared = sharedIds.has(channel.id);
      if (!shared && !settings.personal.some((item) => sameChannel(item, channel))) settings.personal.push(channel);
      const topic = settings.custom.find((item) => item.id === topicId);
      if (topic && !topic.channels.some((item) => sameChannel(item, channel))) topic.channels.push(channel);
    });
  }

  function addTopic(title) {
    const id = `custom-${Date.now().toString(36)}`;
    openTopics.add(id);
    notice = '';
    update((settings) => settings.custom.push({ id, title, channels: [] }));
  }

  function topicLine(id, title, count, enabled, onExpand) {
    const label = el('label', null,
      checkbox(enabled, (on) => update((settings) => { settings.topics[id] = on; })), title);
    const line = el('li', { className: 'ytctrl-ui-topic' }, label, el('span', { className: 'ytctrl-ui-count' }, String(count)));
    if (onExpand) line.append(button(openTopics.has(id) ? '▴' : '▾', onExpand, 'ytctrl-ui-expand'));
    return line;
  }

  function customTopic(topic, settings) {
    const items = [topicLine(topic.id, topic.title, topic.channels.length, settings.topics[topic.id] !== false, () => {
      if (!openTopics.delete(topic.id)) openTopics.add(topic.id);
      render();
    })];
    if (openTopics.has(topic.id)) {
      const body = el('ul', { className: 'ytctrl-ui-body' });
      for (const channel of topic.channels) {
        body.append(channelRow(channel, () => update((s) => {
          const target = s.custom.find((item) => item.id === topic.id);
          if (target) target.channels = target.channels.filter((item) => !sameChannel(item, channel));
        })));
      }
      body.append(el('li', null, addForm(t('addChannelPlaceholder'), (text) => addChannel(topic.id, text))));
      body.append(el('li', null, button(t('deleteTopic'), () => update((s) => {
        s.custom = s.custom.filter((item) => item.id !== topic.id);
        delete s.topics[topic.id];
      }), 'ytctrl-ui-danger')));
      items.push(el('li', null, body));
    }
    return items;
  }

  async function render() {
    const stored = await platform.getState();
    const settings = ytctrlReadSettings(stored.settings);
    const lists = stored.lists || {};
    const sharedChannels = lists.channels || [];
    const sharedTopics = lists.topics || [];
    sharedIds = new Set(sharedChannels.map((channel) => channel.id));

    const header = el('div', { className: 'ytctrl-ui-header' },
      el('strong', null, t('extName')),
      el('label', null, checkbox(settings.enabled, (on) => update((s) => { s.enabled = on; })), t('studyMode')));

    const shared = el('ul', null, ...sharedTopics.map((topic) => {
      const title = (topic.title && (topic.title[platform.language] || topic.title.en)) || topic.id;
      return topicLine(topic.id, title, topic.channels.length, settings.topics[topic.id] !== false, null);
    }));

    const custom = el('ul', null, ...settings.custom.flatMap((topic) => customTopic(topic, settings)));
    const newTopic = addForm(t('newTopicPlaceholder'), addTopic);

    // Removing a personal channel also takes it out of the user's topics.
    const personal = el('ul', null, ...settings.personal.map((channel) => channelRow(channel, () => update((s) => {
      s.personal = s.personal.filter((item) => !sameChannel(item, channel));
      for (const topic of s.custom) topic.channels = topic.channels.filter((item) => !sameChannel(item, channel));
    }))));
    const addPersonal = addForm(t('addChannelPlaceholder'), (text) => addChannel('', text));

    const status = el('span', { className: 'ytctrl-ui-hint' },
      lists.updatedAt ? t('listsUpdated', new Date(lists.updatedAt).toLocaleDateString()) : '');
    const sync = button(t('syncNow'), async () => {
      sync.disabled = true;
      const ok = await platform.sync(true);
      sync.disabled = false;
      if (!ok) status.textContent = t('syncFailed');
    });
    const contribute = el('a', {
      href: YTCTRL_CONFIG.contributeUrl, target: '_blank', rel: 'noopener noreferrer',
    }, t('suggestChannel'));

    root.classList.add('ytctrl-ui');
    root.replaceChildren(
      header,
      el('h2', null, t('topics')),
      el('p', { className: 'ytctrl-ui-hint' }, t('topicsHint')),
      shared, custom, newTopic,
      el('h2', null, t('allowlist')),
      el('p', { className: 'ytctrl-ui-hint' }, t('allowlistHint')),
      el('div', { className: 'ytctrl-ui-shared' },
        el('span', null, t('sharedList', String(sharedChannels.length))),
        el('span', { className: 'ytctrl-ui-links' }, sync, contribute)),
      status,
      el('h3', null, t('personal')),
      ...(settings.personal.length ? [personal] : [el('p', { className: 'ytctrl-ui-hint' }, t('personalEmpty'))]),
      addPersonal,
      ...(notice ? [el('p', { className: 'ytctrl-ui-hint ytctrl-ui-notice' }, notice)] : []),
    );
  }

  platform.onChange(render);
  render();
}
