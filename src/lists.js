// Downloads and checks the channel lists. Shared by the extension and the userscript.

// Reads index.json and every topic file under baseUrl. Throws when anything looks wrong.
// eslint-disable-next-line no-unused-vars
async function ytctrlReadLists(baseUrl) {
  const idPattern = /^UC[\w-]{22}$/;
  const topicPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const fetchJson = async (url) => {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    return response.json();
  };

  const index = await fetchJson(`${baseUrl}index.json`);
  if (index.version !== 1 || !Array.isArray(index.topics)) throw new Error('unsupported index.json');
  const topics = [];
  for (const topic of index.topics) {
    if (typeof topic.id !== 'string' || !topicPattern.test(topic.id)) throw new Error('bad topic id');
    const data = await fetchJson(`${baseUrl}${topic.id}.json`);
    if (!Array.isArray(data.channels)) throw new Error(`bad list ${topic.id}`);
    const channels = data.channels
      .filter((c) => c && typeof c.handle === 'string' && typeof c.id === 'string' && idPattern.test(c.id))
      .map((c) => ({ handle: c.handle, id: c.id, name: String(c.name || '') }));
    topics.push({ id: topic.id, title: topic.title || { en: topic.id }, channels });
  }
  return topics;
}
