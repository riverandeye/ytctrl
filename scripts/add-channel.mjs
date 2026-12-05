#!/usr/bin/env node
// Adds a channel to a topic list. It looks up the channel ID and name on youtube.com.
// Usage: node scripts/add-channel.mjs <topic> <@handle or channel URL> ["note"]
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ID_RE, LISTS_DIR, compareChannels, formatJson, readJson, sortKey } from './lib.mjs';

const [topic, target, note] = process.argv.slice(2);
if (!topic || !target) {
  console.error('Usage: node scripts/add-channel.mjs <topic> <@handle or channel URL> ["note"]');
  process.exit(1);
}

const file = join(LISTS_DIR, `${topic}.json`);
if (!existsSync(file)) {
  console.error(`Unknown topic "${topic}". There is no lists/${topic}.json.`);
  process.exit(1);
}

function channelUrl(input) {
  if (/^https?:\/\//.test(input)) return input;
  if (ID_RE.test(input)) return `https://www.youtube.com/channel/${input}`;
  return `https://www.youtube.com/@${encodeURIComponent(input.replace(/^@/, ''))}`;
}

function decodeEntities(text) {
  return text
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const response = await fetch(channelUrl(target), {
  headers: { 'accept-language': 'en-US,en;q=0.9', 'user-agent': 'Mozilla/5.0' },
});
if (!response.ok) {
  console.error(`youtube.com answered ${response.status} for ${channelUrl(target)}`);
  process.exit(1);
}
const html = await response.text();

const id = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1]
  ?? html.match(/"externalId":"(UC[\w-]{22})"/)?.[1];
const vanity = html.match(/"vanityChannelUrl":"https?:\/\/www\.youtube\.com\/@([^"]+)"/)?.[1];
const title = html.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
if (!id || !vanity || !title) {
  console.error('Could not read the channel page. Check the handle, or add the entry by hand.');
  process.exit(1);
}

const entry = { handle: `@${decodeURIComponent(vanity)}`, id, name: decodeEntities(title).trim() };
if (note) entry.note = note.trim();

const data = readJson(file);
if (data.channels.some((c) => c.id === entry.id || sortKey(c) === sortKey(entry))) {
  console.error(`${entry.handle} is already in lists/${topic}.json`);
  process.exit(1);
}
data.channels.push(entry);
data.channels.sort(compareChannels);
writeFileSync(file, formatJson(data));
console.log(`Added ${entry.handle} (${entry.name}, ${entry.id}) to lists/${topic}.json`);
