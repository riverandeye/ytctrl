// Downloads and checks the shared lists. Used by the extension and the userscript.
//
// allowlist.json holds every allowed channel. It alone decides what is blocked.
// topics.json groups allowed channels by handle. Topics only shape the home page.

// Reads both files under baseUrl. Throws when anything looks wrong.
// Returns { channels: [{ handle, id, name, lang }], topics: [{ id, title, channels: [channel ID] }] }.
// eslint-disable-next-line no-unused-vars
async function ytctrlReadLists(baseUrl) {
  const idPattern = /^UC[\w-]{22}$/;
  const topicPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const fetchJson = async (url) => {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    return response.json();
  };

  const allowlist = await fetchJson(`${baseUrl}allowlist.json`);
  const topicsFile = await fetchJson(`${baseUrl}topics.json`);
  if (!Array.isArray(allowlist.channels) || !Array.isArray(topicsFile.topics)) {
    throw new Error('unsupported list format');
  }

  const channels = allowlist.channels
    .filter((c) => c && typeof c.handle === 'string' && typeof c.id === 'string' && idPattern.test(c.id))
    .map((c) => ({ handle: c.handle, id: c.id, name: String(c.name || ''), lang: typeof c.lang === 'string' ? c.lang : 'en' }));
  const idByHandle = new Map(channels.map((c) => [c.handle.toLowerCase(), c.id]));

  const topics = [];
  for (const topic of topicsFile.topics) {
    if (!topic || typeof topic.id !== 'string' || !topicPattern.test(topic.id)) throw new Error('bad topic id');
    // A topic can only point at channels that are on the allowlist.
    const ids = (Array.isArray(topic.channels) ? topic.channels : [])
      .map((handle) => idByHandle.get(String(handle).toLowerCase()))
      .filter(Boolean);
    topics.push({ id: topic.id, title: topic.title || { en: topic.id }, channels: ids });
  }
  return { channels, topics };
}
