#!/usr/bin/env node
// Checks every file under lists/. Run with: node scripts/validate.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HANDLE_RE, ID_RE, LISTS_DIR, TOPIC_RE, compareChannels, formatJson, sortKey, topicFiles,
} from './lib.mjs';

// With --fix the files are sorted and reformatted in place before checking.
const fix = process.argv.includes('--fix');
const errors = [];
const fail = (file, message) => errors.push(`${file}: ${message}`);

function parse(file) {
  const path = join(LISTS_DIR, file);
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
    if (Array.isArray(data.channels) && data.channels.every((c) => typeof c?.handle === 'string')) {
      data.channels.sort(compareChannels);
    }
    writeFileSync(path, formatJson(data));
  } else if (text !== formatJson(data)) {
    fail(file, 'formatting differs. Use 2-space indent and a trailing newline (node scripts/validate.mjs --fix)');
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

function checkIndex(index) {
  const file = 'index.json';
  onlyKeys(file, 'root', index, ['version', 'topics']);
  if (index.version !== 1) fail(file, '"version" must be 1');
  if (!Array.isArray(index.topics) || index.topics.length === 0) {
    fail(file, '"topics" must be a non-empty array');
    return [];
  }
  const ids = [];
  index.topics.forEach((topic, i) => {
    const where = `topics[${i}]`;
    if (topic === null || typeof topic !== 'object') return fail(file, `${where}: must be an object`);
    onlyKeys(file, where, topic, ['id', 'title']);
    if (typeof topic.id !== 'string' || !TOPIC_RE.test(topic.id)) {
      return fail(file, `${where}: "id" must be lowercase words joined by "-"`);
    }
    if (ids.includes(topic.id)) fail(file, `${where}: duplicate topic "${topic.id}"`);
    ids.push(topic.id);
    if (topic.title === null || typeof topic.title !== 'object' || !isText(topic.title.en)) {
      fail(file, `${where}: "title.en" is required`);
    } else {
      for (const [lang, text] of Object.entries(topic.title)) {
        if (!isText(text)) fail(file, `${where}: "title.${lang}" must be non-empty text`);
      }
    }
  });
  return ids;
}

function checkTopic(file, data) {
  onlyKeys(file, 'root', data, ['channels']);
  if (!Array.isArray(data.channels)) return fail(file, '"channels" must be an array');
  const handles = new Map();
  const ids = new Map();
  data.channels.forEach((channel, i) => {
    const where = `channels[${i}]`;
    if (channel === null || typeof channel !== 'object') return fail(file, `${where}: must be an object`);
    onlyKeys(file, where, channel, ['handle', 'id', 'name', 'note']);
    if (typeof channel.handle !== 'string' || !HANDLE_RE.test(channel.handle)) {
      return fail(file, `${where}: "handle" must look like "@name"`);
    }
    const label = `${where} (${channel.handle})`;
    if (typeof channel.id !== 'string' || !ID_RE.test(channel.id)) {
      fail(file, `${label}: "id" must be the channel ID, "UC" followed by 22 characters`);
    }
    if (!isText(channel.name)) fail(file, `${label}: "name" is required`);
    if ('note' in channel && !isText(channel.note)) fail(file, `${label}: "note" must be non-empty text`);
    const key = sortKey(channel);
    if (handles.has(key)) fail(file, `${label}: duplicate handle, also at channels[${handles.get(key)}]`);
    handles.set(key, i);
    if (ids.has(channel.id)) fail(file, `${label}: duplicate id, also at channels[${ids.get(channel.id)}]`);
    ids.set(channel.id, i);
    if (i > 0 && typeof data.channels[i - 1]?.handle === 'string'
        && compareChannels(data.channels[i - 1], channel) > 0) {
      fail(file, `${label}: channels must be sorted by handle, ignoring case`);
    }
  });
  return data.channels.length;
}

const index = parse('index.json');
let total = 0;
if (index) {
  const ids = checkIndex(index);
  for (const id of ids) {
    const data = parse(`${id}.json`);
    if (data) total += checkTopic(`${id}.json`, data) || 0;
  }
  for (const file of topicFiles()) {
    if (!ids.includes(file.replace(/\.json$/, ''))) fail(file, 'not listed in index.json');
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  console.error(`\n${errors.length} problem(s) found.`);
  process.exit(1);
}
console.log(`✓ lists are valid (${index.topics.length} topics, ${total} channel entries)`);
