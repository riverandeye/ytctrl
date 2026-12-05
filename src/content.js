// Marks video tiles of allowed channels and blocks watch pages of every other channel.
(() => {
  const FROM_PAGE = 'ytctrl-page';
  const FROM_CONTENT = 'ytctrl-content';
  const OVERLAY_ID = 'ytctrl-overlay';
  const TILES = [
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-rich-item-renderer',
    'ytd-playlist-renderer',
    'ytd-radio-renderer',
    'ytd-compact-radio-renderer',
    'ytd-compact-playlist-renderer',
    'ytd-channel-renderer',
    'ytd-playlist-video-renderer',
    'yt-lockup-view-model',
    // Mobile site.
    'ytm-video-with-context-renderer',
    'ytm-compact-video-renderer',
    'ytm-compact-playlist-renderer',
    'ytm-compact-radio-renderer',
    'ytm-compact-channel-renderer',
    'ytm-rich-item-renderer',
    'ytm-playlist-video-renderer',
  ].join(',');
  const CHANNEL_LINK = 'a[href^="/@"], a[href^="/channel/UC"]';
  const platform = YTCTRL_PLATFORM;
  // The owner of a watch page can take a moment to show up. After this long it counts as unknown.
  const OWNER_WAIT_MS = 3000;
  const HOME_ID = 'ytctrl-home';
  const FEED_CACHE_KEY = 'ytctrl:feed';
  const FEED_MAX_AGE_MS = 30 * 60 * 1000;
  const FEED_PER_CHANNEL = 5;
  const FEED_PER_ROW = 24;

  const state = {
    enabled: false,
    ids: new Set(),
    handles: new Set(),
    names: new Set(),
    // True when a personal entry has a handle but no channel ID.
    handleOnly: false,
    // Home page rows: one per enabled topic, plus one for personal channels.
    rows: [],
    // The user's own topics that are turned on, as { id, title }.
    custom: [],
    videos: new Map(), // video ID -> { id, handle }
  };
  let scanTimer = 0;
  let pauseTimer = 0;
  let ownerTimer = 0;
  // Latest videos per channel ID, shown on the home page.
  const feed = { channels: new Map(), loading: false, cacheRead: false };
  let navigatedAt = Date.now();
  let lastUrl = location.href;

  const t = platform.t;

  // Handles are compared without "@", decoded and in lower case.
  function normHandle(handle) {
    let text = String(handle || '').replace(/^\/?@/, '');
    try {
      text = decodeURIComponent(text);
    } catch (e) {
      // Keep the raw text when it is not valid percent-encoding.
    }
    return text.toLowerCase();
  }

  const normName = (name) => String(name || '').trim().toLowerCase();

  function parseChannelPath(path) {
    let match = /^\/@([^/?#]+)/.exec(path);
    if (match) return { id: '', handle: normHandle(match[1]) };
    match = /^\/channel\/(UC[\w-]{22})/.exec(path);
    if (match) return { id: match[1], handle: '' };
    return null;
  }

  function isAllowed(channel) {
    return Boolean(channel)
      && ((channel.id && state.ids.has(channel.id))
        || (channel.handle && state.handles.has(normHandle(channel.handle))));
  }

  function rebuildAllowlist(lists, settings) {
    state.ids = new Set();
    state.handles = new Set();
    state.names = new Set();
    const add = (channel) => {
      if (channel.id) state.ids.add(channel.id);
      if (channel.handle) state.handles.add(normHandle(channel.handle));
      if (channel.name) state.names.add(normName(channel.name));
    };
    state.rows = [];
    const addRow = (id, title, channels) => {
      const channelIds = channels.map((channel) => channel.id).filter(Boolean);
      if (channelIds.length) state.rows.push({ id, title, channelIds });
    };
    for (const topic of (lists && lists.topics) || []) {
      if (settings.topics[topic.id] === false) continue;
      topic.channels.forEach(add);
      const title = topic.title || {};
      addRow(topic.id, title[platform.language] || title.en || topic.id, topic.channels);
    }
    state.custom = [];
    for (const topic of settings.custom) {
      if (settings.topics[topic.id] === false) continue;
      topic.channels.forEach(add);
      state.custom.push({ id: topic.id, title: topic.title });
      addRow(topic.id, topic.title, topic.channels);
    }
    settings.personal.forEach(add);
    addRow('personal', t('personal'), settings.personal);
    state.handleOnly = [...settings.personal, ...settings.custom.flatMap((topic) => topic.channels)]
      .some((channel) => channel.handle && !channel.id);
  }

  async function load() {
    const stored = await platform.getState();
    const settings = ytctrlReadSettings(stored.settings);
    state.enabled = settings.enabled;
    rebuildAllowlist(stored.lists, settings);
    apply();
  }

  function apply() {
    const root = document.documentElement;
    if (state.enabled) {
      root.dataset.ytctrlMode = 'on';
    } else {
      delete root.dataset.ytctrlMode;
    }
    scan();
  }

  // ---- Tiles ----

  function videoIdOf(tile) {
    const link = tile.querySelector('a[href*="/watch?"]');
    if (!link) return '';
    try {
      return new URL(link.href, location.origin).searchParams.get('v') || '';
    } catch (e) {
      return '';
    }
  }

  function nameOf(tile) {
    const el = tile.querySelector('ytd-channel-name #text, ytd-channel-name, yt-content-metadata-view-model');
    const text = el ? (el.innerText || el.textContent || '') : '';
    return normName(text.split('\n')[0]);
  }

  function tileAllowed(tile, pageChannel) {
    const link = tile.querySelector(CHANNEL_LINK);
    const linked = link ? parseChannelPath(link.getAttribute('href')) : null;
    const known = state.videos.get(videoIdOf(tile));
    if (linked || known) return isAllowed(linked) || isAllowed(known);
    // Tiles on a channel page do not repeat the channel.
    if (pageChannel) return isAllowed(pageChannel);
    // Last resort when nothing else identifies the channel.
    const name = nameOf(tile);
    return name !== '' && state.names.has(name);
  }

  function scanTiles() {
    const pageChannel = parseChannelPath(location.pathname);
    for (const tile of document.querySelectorAll(TILES)) {
      const nested = tile.parentElement && tile.parentElement.closest(TILES);
      const mark = nested ? 'skip' : tileAllowed(tile, pageChannel) ? 'ok' : 'hide';
      if (tile.dataset.ytctrl !== mark) tile.dataset.ytctrl = mark;
    }
  }

  // ---- Home page ----

  function decodeXml(text) {
    return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
  }

  // Reads one channel's public feed. Shorts are left out.
  async function fetchChannelVideos(channelId) {
    const response = await fetch(`/feeds/videos.xml?channel_id=${channelId}`, { credentials: 'omit' });
    if (!response.ok) return [];
    const xml = await response.text();
    const videos = [];
    for (const entry of xml.match(/<entry>[\s\S]*?<\/entry>/g) || []) {
      const pick = (pattern) => (pattern.exec(entry) || [])[1] || '';
      const id = pick(/<yt:videoId>([\w-]{11})<\/yt:videoId>/);
      const link = pick(/<link rel="alternate" href="([^"]+)"/);
      if (!id || link.includes('/shorts/')) continue;
      videos.push({
        id,
        channelId,
        title: decodeXml(pick(/<title>([\s\S]*?)<\/title>/)),
        channel: decodeXml(pick(/<author>\s*<name>([\s\S]*?)<\/name>/)),
        published: Date.parse(pick(/<published>([^<]+)<\/published>/)) || 0,
      });
      if (videos.length >= FEED_PER_CHANNEL) break;
    }
    return videos;
  }

  function readFeedCache() {
    feed.cacheRead = true;
    try {
      const cached = JSON.parse(localStorage.getItem(FEED_CACHE_KEY)) || {};
      for (const [channelId, entry] of Object.entries(cached)) {
        if (entry && Array.isArray(entry.videos)) feed.channels.set(channelId, entry);
      }
    } catch (e) {
      // No usable cache.
    }
  }

  // Fetches the channels that are missing or old. Channels already loaded are kept.
  async function loadFeed(channelIds) {
    if (!feed.cacheRead) readFeedCache();
    const now = Date.now();
    const queue = channelIds.filter((id) => {
      const entry = feed.channels.get(id);
      return !entry || now - entry.at > FEED_MAX_AGE_MS;
    });
    if (feed.loading || !queue.length) return;
    feed.loading = true;
    const loaded = [];
    const worker = async () => {
      while (queue.length) {
        const channelId = queue.shift();
        let videos = [];
        try {
          videos = await fetchChannelVideos(channelId);
        } catch (e) {
          // One channel failing must not empty the page.
        }
        loaded.push([channelId, { at: now, videos }]);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    for (const [channelId, entry] of loaded) feed.channels.set(channelId, entry);
    try {
      localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(Object.fromEntries(feed.channels)));
    } catch (e) {
      // The cache is optional.
    }
    feed.loading = false;
    scheduleScan();
  }

  function rowVideos(row) {
    const videos = [];
    for (const channelId of row.channelIds) {
      const entry = feed.channels.get(channelId);
      if (entry) videos.push(...entry.videos);
    }
    return videos.sort((a, b) => b.published - a.published).slice(0, FEED_PER_ROW);
  }

  function homeCard(video) {
    const card = document.createElement('a');
    card.className = 'ytctrl-card';
    card.href = `/watch?v=${video.id}`;
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.alt = '';
    image.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
    const title = document.createElement('span');
    title.className = 'ytctrl-card-title';
    title.textContent = video.title;
    const meta = document.createElement('span');
    meta.className = 'ytctrl-card-meta';
    const date = video.published ? new Date(video.published).toLocaleDateString() : '';
    meta.textContent = [video.channel, date].filter(Boolean).join(' · ');
    card.append(image, title, meta);
    return card;
  }

  function scrollButton(strip, direction) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `ytctrl-scroll ytctrl-scroll-${direction < 0 ? 'prev' : 'next'}`;
    el.textContent = direction < 0 ? '‹' : '›';
    el.addEventListener('click', () => {
      strip.scrollBy({ left: direction * strip.clientWidth * 0.9, behavior: 'smooth' });
    });
    return el;
  }

  // One horizontal row of videos for a topic.
  function homeRow(row, videos) {
    const section = document.createElement('section');
    section.className = 'ytctrl-row';
    section.dataset.row = row.id;
    const heading = document.createElement('h2');
    heading.textContent = row.title;
    const strip = document.createElement('div');
    strip.className = 'ytctrl-strip';
    strip.append(...videos.map(homeCard));
    const wrap = document.createElement('div');
    wrap.className = 'ytctrl-strip-wrap';
    wrap.append(scrollButton(strip, -1), strip, scrollButton(strip, 1));
    section.append(heading, wrap);
    return section;
  }

  function renderHome() {
    const old = document.getElementById(HOME_ID);
    const host = state.enabled && location.pathname === '/'
      ? document.querySelector('ytd-browse[page-subtype="home"], ytm-browse') : null;
    if (!host) {
      if (old) old.remove();
      return;
    }
    loadFeed(state.rows.flatMap((row) => row.channelIds));
    const rows = state.rows.map((row) => ({ row, videos: rowVideos(row) }))
      .filter((item) => item.videos.length);
    const version = `${feed.loading}|${rows.map((item) => (
      `${item.row.id}:${item.videos.length}:${item.videos[0].id}`)).join('|')}`;
    if (old && old.parentElement === host && old.dataset.version === version) return;
    if (old) old.remove();

    const home = document.createElement('div');
    home.id = HOME_ID;
    home.dataset.version = version;
    for (const item of rows) {
      for (const video of item.videos) state.videos.set(video.id, { id: video.channelId, handle: '' });
      home.append(homeRow(item.row, item.videos));
    }
    if (!rows.length && !feed.loading) {
      const message = document.createElement('p');
      message.textContent = t('homeHidden');
      home.append(message);
    }
    host.prepend(home);
  }

  // ---- Watch page ----

  // The element that shows the channel of the video being watched.
  function ownerBox(videoId) {
    const flexy = document.querySelector('ytd-watch-flexy');
    if (flexy) {
      // The box keeps the previous video's channel for a moment after navigation.
      if (flexy.getAttribute('video-id') !== videoId) return null;
      return flexy.querySelector('ytd-watch-metadata ytd-video-owner-renderer');
    }
    return document.querySelector('ytm-slim-video-metadata-section-renderer');
  }

  function currentOwner(videoId) {
    const owner = { id: '', handle: '', name: '' };
    const known = state.videos.get(videoId);
    if (known) Object.assign(owner, known);
    const box = ownerBox(videoId);
    const link = box && box.querySelector(CHANNEL_LINK);
    const linked = link ? parseChannelPath(link.getAttribute('href')) : null;
    if (linked && (!owner.id || !linked.id || linked.id === owner.id)) {
      owner.id = owner.id || linked.id;
      owner.handle = owner.handle || linked.handle;
      const name = box.querySelector('ytd-channel-name #text, ytd-channel-name, .slim-owner-channel-name');
      owner.name = name ? (name.innerText || name.textContent || '').split('\n')[0].trim() : '';
    }
    return owner.id || owner.handle ? owner : null;
  }

  function checkPage() {
    clearTimeout(ownerTimer);
    if (!state.enabled) return hideOverlay();
    if (location.pathname.startsWith('/shorts')) return showOverlay('shorts', null);
    if (location.pathname !== '/watch') return hideOverlay();
    const videoId = new URLSearchParams(location.search).get('v') || '';
    const owner = currentOwner(videoId);
    if (isAllowed(owner)) return hideOverlay();
    // A handle-only personal entry can match only after the owner box has loaded.
    const complete = owner && owner.id && (owner.handle || !state.handleOnly);
    const waited = Date.now() - navigatedAt;
    if (!complete && waited < OWNER_WAIT_MS) {
      ownerTimer = setTimeout(checkPage, OWNER_WAIT_MS - waited + 50);
      return undefined;
    }
    return showOverlay(owner ? 'channel' : 'unknown', owner);
  }

  function pauseVideos() {
    for (const video of document.querySelectorAll('video')) {
      if (!video.paused) video.pause();
    }
  }

  function hideOverlay() {
    clearInterval(pauseTimer);
    pauseTimer = 0;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) overlay.remove();
  }

  function button(label, onClick, primary) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    if (primary) el.className = 'ytctrl-primary';
    el.addEventListener('click', onClick);
    return el;
  }

  function showOverlay(kind, owner) {
    const key = `${kind}:${owner ? `${owner.id}|${owner.handle}|${owner.name}` : ''}:${
      state.custom.map((topic) => `${topic.id}=${topic.title}`).join('|')}`;
    let overlay = document.getElementById(OVERLAY_ID);
    if (overlay && overlay.dataset.key === key) return;
    if (overlay) overlay.remove();
    if (!document.body) return;

    overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.dataset.key = key;
    const card = document.createElement('div');
    card.className = 'ytctrl-card';
    const title = document.createElement('h1');
    const text = document.createElement('p');
    const actions = document.createElement('div');
    actions.className = 'ytctrl-actions';

    if (kind === 'shorts') {
      title.textContent = t('shortsTitle');
      text.textContent = t('shortsText');
    } else if (kind === 'unknown') {
      title.textContent = t('unknownTitle');
      text.textContent = t('unknownText');
    } else {
      const label = owner.name || (owner.handle ? `@${owner.handle}` : owner.id);
      title.textContent = t('blockedTitle');
      text.textContent = t('blockedText', label);
    }

    actions.append(button(t('goBack'), () => {
      if (history.length > 1) history.back();
      else location.href = '/';
    }, true));
    if (kind === 'channel') {
      // With own topics the user picks where the channel goes.
      const target = document.createElement('select');
      target.title = t('allowIn');
      for (const [value, label] of [['', t('personal')], ...state.custom.map((topic) => [topic.id, topic.title])]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        target.append(option);
      }
      actions.append(button(t('allowForMe'), () => allowPersonally(owner, target.value)));
      if (state.custom.length) actions.append(target);
      const suggest = document.createElement('a');
      suggest.href = YTCTRL_CONFIG.contributeUrl;
      suggest.target = '_blank';
      suggest.rel = 'noopener noreferrer';
      suggest.textContent = t('suggestChannel');
      actions.append(suggest);
    }

    card.append(title, text, actions);
    overlay.append(card);
    document.body.append(overlay);
    pauseVideos();
    if (!pauseTimer) pauseTimer = setInterval(pauseVideos, 300);
  }

  // Adds the channel to one of the user's own topics, or to the personal list when topicId is empty.
  async function allowPersonally(owner, topicId) {
    const stored = await platform.getState();
    const settings = ytctrlReadSettings(stored.settings);
    const topic = settings.custom.find((item) => item.id === topicId);
    const target = topic ? topic.channels : settings.personal;
    const exists = target.some((c) => (owner.id && c.id === owner.id)
      || (owner.handle && normHandle(c.handle) === owner.handle));
    if (!exists) {
      target.push({
        id: owner.id,
        handle: owner.handle ? `@${owner.handle}` : '',
        name: owner.name || '',
      });
    }
    // The change listener below picks this up and removes the overlay.
    await platform.setSettings(settings);
  }

  // ---- Wiring ----

  function scan() {
    scanTimer = 0;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      navigatedAt = Date.now();
    }
    const page = location.pathname === '/' ? 'home' : 'other';
    if (document.documentElement.dataset.ytctrlPage !== page) {
      document.documentElement.dataset.ytctrlPage = page;
    }
    if (state.enabled) scanTiles();
    renderHome();
    checkPage();
  }

  function scheduleScan() {
    if (!scanTimer) scanTimer = setTimeout(scan, 150);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== FROM_PAGE) return;
    for (const [videoId, channel] of event.data.videos || []) {
      if (typeof videoId !== 'string' || !channel) continue;
      state.videos.set(videoId, { id: String(channel.id || ''), handle: normHandle(channel.handle) });
    }
    scheduleScan();
  });
  window.postMessage({ source: FROM_CONTENT, type: 'replay' }, location.origin);

  platform.onChange(load);

  // YouTube reuses tile elements for other videos, so every change leads to a fresh scan.
  new MutationObserver(scheduleScan).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['href', 'video-id'],
  });
  document.addEventListener('yt-navigate-finish', scheduleScan);

  load();
})();
