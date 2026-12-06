#!/usr/bin/env node
// Checks lists/allowlist.json and lists/topics.json. Run with: node scripts/validate.mjs
// With --fix the files are sorted and reformatted in place before checking.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  ALLOWLIST_FILE, HANDLE_RE, ID_RE, TOPICS_FILE, TOPIC_RE,
  compareChannels, compareHandles, formatJson, handleKey,
} from './lib.mjs';

const fix = process.argv.includes('--fix');
const errors = [];
const fail = (file, message) => errors.push(`${file}: ${message}`);

function parse(file, path, sort) {
  if (!existsSync(path)) {
    fail(file, 'file is missing');
    return null;
  }
  const text = readFileSync(path, 'utf8');
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    fail(file, `invalid JSON (${e.message})`);
    return null;
  }
  if (fix) {
    try {
      sort(data);
    } catch (e) {
      // The checks below report what is wrong with the content.
    }
    writeFileSync(path, formatJson(data));
  } else if (text !== formatJson(data)) {
    fail(file, 'formatting differs. Run: node scripts/validate.mjs --fix');
  }
  return data;
}

function onlyKeys(file, where, obj, allowed) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) fail(file, `${where}: unknown key "${key}"`);
  }
}

function isText(value) {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim();
}

// Returns the handle keys of every valid channel.
function checkAllowlist(data) {
  const file = 'allowlist.json';
  const handles = new Map();
  const ids = new Map();
  onlyKeys(file, 'root', data, ['channels']);
  if (!Array.isArray(data.channels) || data.channels.length === 0) {
    fail(file, '"channels" must be a non-empty array');
    return handles;
  }
  data.channels.forEach((channel, i) => {
    const where = `channels[${i}]`;
    if (channel === null || typeof channel !== 'object') return fail(file, `${where}: must be an object`);
    onlyKeys(file, where, channel, ['handle', 'id', 'name', 'lang', 'note']);
    if (typeof channel.handle !== 'string' || !HANDLE_RE.test(channel.handle)) {
      return fail(file, `${where}: "handle" must look like "@name"`);
    }
    const label = `${where} (${channel.handle})`;
    if (typeof channel.id !== 'string' || !ID_RE.test(channel.id)) {
      fail(file, `${label}: "id" must be the channel ID, "UC" followed by 22 characters`);
    }
    if (!isText(channel.name)) fail(file, `${label}: "name" is required`);
    if ('lang' in channel && (typeof channel.lang !== 'string' || !/^[a-z]{2,3}$/.test(channel.lang) || channel.lang === 'en')) {
      fail(file, `${label}: "lang" must be a language code like "ko". Leave it out for English`);
    }
    if ('note' in channel && !isText(channel.note)) fail(file, `${label}: "note" must be non-empty text`);
    const key = handleKey(channel.handle);
    if (handles.has(key)) fail(file, `${label}: duplicate handle, also at channels[${handles.get(key)}]`);
    handles.set(key, i);
    if (ids.has(channel.id)) fail(file, `${label}: duplicate id, also at channels[${ids.get(channel.id)}]`);
    ids.set(channel.id, i);
    if (i > 0 && typeof data.channels[i - 1]?.handle === 'string'
        && compareChannels(data.channels[i - 1], channel) > 0) {
      fail(file, `${label}: channels must be sorted by handle, ignoring case`);
    }
  });
  return handles;
}

function checkTopics(data, allowed) {
  const file = 'topics.json';
  onlyKeys(file, 'root', data, ['topics']);
  if (!Array.isArray(data.topics) || data.topics.length === 0) {
    return fail(file, '"topics" must be a non-empty array');
  }
  const ids = [];
  data.topics.forEach((topic, i) => {
    const where = `topics[${i}]`;
    if (topic === null || typeof topic !== 'object') return fail(file, `${where}: must be an object`);
    onlyKeys(file, where, topic, ['id', 'title', 'channels']);
    if (typeof topic.id !== 'string' || !TOPIC_RE.test(topic.id)) {
      return fail(file, `${where}: "id" must be lowercase words joined by "-"`);
    }
    const label = `${where} (${topic.id})`;
    if (ids.includes(topic.id)) fail(file, `${label}: duplicate topic id`);
    ids.push(topic.id);
    if (topic.title === null || typeof topic.title !== 'object' || !isText(topic.title.en)) {
      fail(file, `${label}: "title.en" is required`);
    } else {
      for (const [lang, text] of Object.entries(topic.title)) {
        if (!isText(text)) fail(file, `${label}: "title.${lang}" must be non-empty text`);
      }
    }
    if (!Array.isArray(topic.channels) || topic.channels.length === 0) {
      return fail(file, `${label}: "channels" must be a non-empty array of handles`);
    }
    const seen = new Set();
    topic.channels.forEach((handle, j) => {
      if (typeof handle !== 'string' || !HANDLE_RE.test(handle)) {
        return fail(file, `${label}: channels[${j}] must look like "@name"`);
      }
      const key = handleKey(handle);
      if (!allowed.has(key)) fail(file, `${label}: ${handle} is not in allowlist.json`);
      if (seen.has(key)) fail(file, `${label}: ${handle} is listed twice`);
      seen.add(key);
      if (j > 0 && typeof topic.channels[j - 1] === 'string' && compareHandles(topic.channels[j - 1], handle) > 0) {
        fail(file, `${label}: channels must be sorted by handle, ignoring case`);
      }
    });
  });
  return undefined;
}

const allowlist = parse('allowlist.json', ALLOWLIST_FILE, (data) => data.channels.sort(compareChannels));
const topics = parse('topics.json', TOPICS_FILE, (data) => {
  for (const topic of data.topics) topic.channels.sort(compareHandles);
});
const allowed = allowlist ? checkAllowlist(allowlist) : new Map();
if (allowlist && topics) checkTopics(topics, allowed);

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  console.error(`\n${errors.length} problem(s) found.`);
  process.exit(1);
}
console.log(`✓ lists are valid (${allowlist.channels.length} allowed channels, ${topics.topics.length} topics)`);
