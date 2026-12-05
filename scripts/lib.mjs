// Shared helpers for the list scripts.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LISTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'lists');

export const HANDLE_RE = /^@[^\s/@]+$/u;
export const ID_RE = /^UC[\w-]{22}$/;
export const TOPIC_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

// Lists are stored in this exact format so that diffs stay small.
export function formatJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

export function sortKey(channel) {
  return channel.handle.slice(1).toLowerCase();
}

export function compareChannels(a, b) {
  const ka = sortKey(a);
  const kb = sortKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

export function topicFiles() {
  return readdirSync(LISTS_DIR).filter((f) => f.endsWith('.json') && f !== 'index.json');
}
