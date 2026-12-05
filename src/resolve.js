// Looks a channel up on YouTube from a handle, a channel URL or a channel ID.

// Returns { id, handle, name }, or null when the channel cannot be found.
// eslint-disable-next-line no-unused-vars
async function ytctrlResolveChannel(input) {
  const text = String(input || '').trim();
  const byId = /(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?#])/.exec(text);
  const byHandle = /(?:^|youtube\.com\/)@([^\s/?#]+)/.exec(text);
  let path;
  if (byId) path = `/channel/${byId[1]}`;
  else if (byHandle) path = `/@${byHandle[1]}`;
  else if (/^[^\s/:]+$/.test(text)) path = `/@${text}`;
  else return null;

  // Inside a YouTube page the request has to stay on that page's own site.
  const base = /(^|\.)youtube\.com$/.test(location.hostname) ? location.origin : 'https://www.youtube.com';
  const response = await fetch(base + encodeURI(path), { credentials: 'omit' });
  if (!response.ok) return null;
  const html = await response.text();

  const pick = (...patterns) => {
    for (const pattern of patterns) {
      const match = pattern.exec(html);
      if (match) return match[1];
    }
    return '';
  };
  // The desktop and mobile pages write the same data with different escaping.
  const id = pick(
    /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/,
    /externalId\W{1,12}(UC[\w-]{22})/,
    /<meta itemprop="identifier" content="(UC[\w-]{22})"/,
  );
  if (!id) return null;
  let handle = pick(/vanityChannelUrl[^@]{0,60}@([^"\\&<]+)/);
  try {
    handle = decodeURIComponent(handle);
  } catch (e) {
    // Keep the raw text.
  }
  const name = pick(/<meta property="og:title" content="([^"]*)"/)
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&').trim();
  return { id, handle: handle ? `@${handle}` : '', name };
}
