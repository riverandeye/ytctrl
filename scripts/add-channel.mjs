#!/usr/bin/env node
// Adds a channel to the allowlist, and to topics when asked.
// It looks up the channel ID and name on youtube.com.
// Usage: node scripts/add-channel.mjs <@handle or channel URL> [--topic <id>]... [--lang <code>] [--note "text"]
import { writeFileSync } from 'node:fs';
import {
  ALLOWLIST_FILE, ID_RE, TOPICS_FILE, compareChannels, compareHandles, formatJson, handleKey, readJson,
} from './lib.mjs';

const args = process.argv.slice(2);
const topicIds = [];
let note = '';
let lang = '';
let target = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--topic') topicIds.push(args[++i]);
  else if (args[i] === '--lang') lang = (args[++i] || '').trim();
  else if (args[i] === '--note') note = (args[++i] || '').trim();
  else if (!target) target = args[i];
}
if (!target) {
  console.error('Usage: node scripts/add-channel.mjs <@handle or channel URL> [--topic <id>]... [--lang <code>] [--note "text"]');
  process.exit(1);
}

const allowlist = readJson(ALLOWLIST_FILE);
const topics = readJson(TOPICS_FILE);
for (const id of topicIds) {
  if (!topics.topics.some((topic) => topic.id === id)) {
    console.error(`Unknown topic "${id}". Topics: ${topics.topics.map((topic) => topic.id).join(', ')}`);
    process.exit(1);
  }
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
if (lang && lang !== 'en') entry.lang = lang;
if (note) entry.note = note;

const existing = allowlist.channels.find((c) => c.id === entry.id || handleKey(c.handle) === handleKey(entry.handle));
if (existing) {
  console.log(`${existing.handle} is already in lists/allowlist.json`);
} else {
  allowlist.channels.push(entry);
  allowlist.channels.sort(compareChannels);
  writeFileSync(ALLOWLIST_FILE, formatJson(allowlist));
  console.log(`Added ${entry.handle} (${entry.name}, ${entry.id}) to lists/allowlist.json`);
}

const handle = (existing || entry).handle;
let topicsChanged = false;
for (const topicId of topicIds) {
  const topic = topics.topics.find((item) => item.id === topicId);
  if (topic.channels.some((item) => handleKey(item) === handleKey(handle))) continue;
  topic.channels.push(handle);
  topic.channels.sort(compareHandles);
  topicsChanged = true;
  console.log(`Added ${handle} to topic "${topicId}"`);
}
if (topicsChanged) writeFileSync(TOPICS_FILE, formatJson(topics));
