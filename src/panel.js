// Settings button and panel of the userscript. The extension uses its popup instead.
(() => {
  const platform = YTCTRL_PLATFORM;
  const t = platform.t;
  let open = false;

  function readSettings(raw) {
    const settings = raw || {};
    return {
      enabled: settings.enabled !== false,
      topics: settings.topics || {},
      personal: Array.isArray(settings.personal) ? settings.personal : [],
    };
  }

  // Changes run one after another, so two quick taps cannot overwrite each other.
  let pendingUpdate = Promise.resolve();

  function update(change) {
    pendingUpdate = pendingUpdate.then(async () => {
      const settings = readSettings((await platform.getState()).settings);
      change(settings);
      await platform.setSettings(settings);
    });
    return pendingUpdate;
  }

  function element(tag, props, ...children) {
    const el = Object.assign(document.createElement(tag), props || {});
    el.append(...children);
    return el;
  }

  function checkbox(checked, onChange) {
    const box = element('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => onChange(box.checked));
    return box;
  }

  function buildPanel(settings, lists) {
    const panel = element('div', { id: 'ytctrl-panel' });
    panel.append(element('label', { className: 'ytctrl-main' }, t('studyMode'),
      checkbox(settings.enabled, (on) => update((s) => { s.enabled = on; }))));

    panel.append(element('h2', null, t('topics')));
    for (const topic of lists.topics) {
      const title = topic.title[platform.language] || topic.title.en || topic.id;
      panel.append(element('label', null, `${title} (${topic.channels.length})`,
        checkbox(settings.topics[topic.id] !== false, (on) => update((s) => { s.topics[topic.id] = on; }))));
    }

    panel.append(element('h2', null, t('personal')));
    if (!settings.personal.length) {
      panel.append(element('p', { className: 'ytctrl-hint' }, t('personalEmpty')));
    }
    for (const channel of settings.personal) {
      const remove = element('button', { type: 'button' }, t('remove'));
      remove.addEventListener('click', () => update((s) => {
        s.personal = s.personal.filter((c) => c.id !== channel.id || c.handle !== channel.handle);
      }));
      panel.append(element('div', { className: 'ytctrl-row' },
        element('span', null, channel.name || channel.handle || channel.id), remove));
    }
    return panel;
  }

  async function render() {
    if (!document.body) return;
    const stored = await platform.getState();
    const settings = readSettings(stored.settings);

    let button = document.getElementById('ytctrl-button');
    if (!button) {
      button = element('button', { id: 'ytctrl-button', type: 'button', title: t('extName') }, '✓');
      button.addEventListener('click', () => {
        open = !open;
        render();
      });
      document.body.append(button);
    }
    button.toggleAttribute('data-off', !settings.enabled);

    const old = document.getElementById('ytctrl-panel');
    if (old) old.remove();
    if (open) document.body.append(buildPanel(settings, stored.lists));
  }

  platform.onChange(render);
  if (document.body) render();
  else document.addEventListener('DOMContentLoaded', render);
  platform.sync(false);
})();
