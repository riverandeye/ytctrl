// Settings button and panel of the userscript. The extension uses its popup instead.
(() => {
  const platform = YTCTRL_PLATFORM;
  const panel = document.createElement('div');
  panel.id = 'ytctrl-panel';
  panel.hidden = true;
  const button = document.createElement('button');
  button.id = 'ytctrl-button';
  button.type = 'button';
  button.title = platform.t('extName');
  button.textContent = '✓';
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
  });

  async function refreshButton() {
    const settings = ytctrlReadSettings((await platform.getState()).settings);
    button.toggleAttribute('data-off', !settings.enabled);
  }

  function start() {
    document.body.append(button, panel);
    ytctrlRenderSettings(panel, platform);
    platform.onChange(refreshButton);
    refreshButton();
    platform.sync(false);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
