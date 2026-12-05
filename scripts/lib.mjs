// Shared helpers for the list scripts.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LISTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'lists');
// Every channel that study mode allows.
export const ALLOWLIST_FILE = join(LISTS_DIR, 'allowlist.json');
// Groups of allowed channels, used only for the rows on the home page.
export const TOPICS_FILE = join(LISTS_DIR, 'topics.json');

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

// Handles are compared without "@" and ignoring case.
export function handleKey(handle) {
  return handle.slice(1).toLowerCase();
}

export function compareHandles(a, b) {
  const ka = handleKey(a);
  const kb = handleKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

export function compareChannels(a, b) {
  return compareHandles(a.handle, b.handle);
}
