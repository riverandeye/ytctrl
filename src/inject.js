// Runs in the page's own JavaScript world.
// Many video tiles do not link to their channel, so this script reads the data
// YouTube loads and tells the content script which channel each video belongs to.
(() => {
  const FROM_PAGE = 'ytctrl-page';
  const FROM_CONTENT = 'ytctrl-content';
  const ID_RE = /^UC[\w-]{22}$/;
  const VIDEO_RE = /^[\w-]{11}$/;
  const API_RE = /\/youtubei\/v1\/(next|search|browse|player)\b/;
  const MAX_VIDEOS = 5000;
  const MAX_DEPTH = 60;

  const videos = new Map(); // video ID -> { id, handle }
  let queue = [];
  let timer = 0;

  function flush() {
    timer = 0;
    if (!queue.length) return;
    window.postMessage({ source: FROM_PAGE, videos: queue }, location.origin);
    queue = [];
  }

  function record(videoId, channel) {
    const known = videos.get(videoId);
    if (known && known.id === channel.id && (known.handle || !channel.handle)) return;
    if (videos.size >= MAX_VIDEOS) videos.clear();
    const entry = { id: channel.id, handle: channel.handle || (known && known.id === channel.id ? known.handle : '') };
    videos.set(videoId, entry);
    queue.push([videoId, entry]);
    if (!timer) timer = setTimeout(flush, 0);
  }

  // Returns the first channel link found under node.
  function findChannel(node, depth) {
    if (node === null || typeof node !== 'object' || depth > 25) return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findChannel(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    const browse = node.browseEndpoint;
    if (browse && typeof browse.browseId === 'string' && ID_RE.test(browse.browseId)) {
      const base = typeof browse.canonicalBaseUrl === 'string' ? browse.canonicalBaseUrl : '';
      return { id: browse.browseId, handle: base.startsWith('/@') ? base.slice(1) : '' };
    }
    for (const key in node) {
      const found = findChannel(node[key], depth + 1);
      if (found) return found;
    }
    return null;
  }

  function walk(node, depth) {
    if (node === null || typeof node !== 'object' || depth > MAX_DEPTH) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const videoId = typeof node.videoId === 'string' ? node.videoId
      : typeof node.contentId === 'string' ? node.contentId : '';
    if (VIDEO_RE.test(videoId)) {
      if (typeof node.channelId === 'string' && ID_RE.test(node.channelId)) {
        record(videoId, { id: node.channelId, handle: '' });
      } else {
        const channel = findChannel(node, 0);
        if (channel) record(videoId, channel);
      }
    }
    for (const key in node) walk(node[key], depth + 1);
  }

  function scan(data) {
    try {
      walk(data, 0);
    } catch (e) {
      // The data shape is not under our control. A failed scan only means fewer known videos.
    }
  }

  function scanGlobals() {
    scan(window.ytInitialData);
    scan(window.ytInitialPlayerResponse);
  }

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const promise = originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
      if (API_RE.test(url)) {
        promise.then((response) => response.clone().json()).then(scan).catch(() => {});
      }
    } catch (e) {
      // Never break the page's own request.
    }
    return promise;
  };

  document.addEventListener('DOMContentLoaded', scanGlobals);
  window.addEventListener('load', scanGlobals);
  // Fired after every in-page navigation. The detail carries the data of the new page.
  document.addEventListener('yt-navigate-finish', (event) => {
    scan(event.detail && event.detail.response);
    scanGlobals();
  });

  // The content script asks for everything known so far when it starts.
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== FROM_CONTENT) return;
    if (event.data.type === 'replay' && videos.size) {
      window.postMessage({ source: FROM_PAGE, videos: [...videos] }, location.origin);
    }
  });
})();
