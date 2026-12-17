// Obsidian Prism Plus — Ch27 Bookmarks Backend Service
// Adapted from LNPANDY/agy-bookmarks (MIT) with Zero-ASAR atomic persistence,
// symlink protection, strict field validation, 5-color tag whitelist & prototype pollution guards.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertNotSymlinkSync,
  writeFileAtomicSync,
} from '../daemon/fs-atomic.mjs';

export const BOOKMARKS_FILENAME = 'obsidian-prism-plus-bookmarks.json';
export const BOOKMARK_COLORS = Object.freeze(['blue', 'amber', 'emerald', 'rose', 'violet']);
export const BOOKMARK_KINDS = Object.freeze(['message', 'artifact', 'selection']);
export const BOOKMARK_ROLES = Object.freeze(['user', 'assistant', 'artifact']);
export const DEFAULT_MAX_BOOKMARKS = 1000;

const BOOKMARK_COLOR_SET = new Set(BOOKMARK_COLORS);
const BOOKMARK_KIND_SET = new Set(BOOKMARK_KINDS);
const BOOKMARK_ROLE_SET = new Set(BOOKMARK_ROLES);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const SAFE_CONV_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

const MAX_STORE_BYTES = 4 * 1024 * 1024;
const MAX_TITLE_LEN = 120;
const MAX_EXCERPT_LEN = 800;
const MAX_NOTE_LEN = 600;
const MAX_CONV_TITLE_LEN = 160;
const MAX_URI_LEN = 1024;
const MAX_QUOTE_LEN = 600;
const MAX_FP_LEN = 160;

const COLOR_ALIASES = Object.freeze({
  green: 'emerald',
  purple: 'violet',
});

function hasOwn(obj, key) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === null || proto === Object.prototype || Object.getPrototypeOf(proto) === null;
}

function hasForbiddenKeysDeep(val, depth = 0) {
  if (depth > 8 || !val || typeof val !== 'object') return false;
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i += 1) {
      if (hasForbiddenKeysDeep(val[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(val);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeysDeep(val[k], depth + 1)) return true;
  }
  return false;
}

function stripForbiddenKeysDeep(val, depth = 0) {
  if (depth > 8 || !val || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => stripForbiddenKeysDeep(item, depth + 1));
  }
  const out = Object.create(null);
  for (const k of Object.keys(val)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = stripForbiddenKeysDeep(val[k], depth + 1);
  }
  return out;
}

function sanitizeText(raw, maxLen, { singleLine = false, trim = true } = {}) {
  if (raw === null || raw === undefined) return '';
  let str = String(raw).replace(/\0/g, '');
  if (singleLine) {
    str = str.replace(/[\r\n]+/g, ' ');
  }
  if (trim) str = str.trim();
  return str.slice(0, maxLen);
}

function normalizeOptionalIndex(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 10_000_000) return null;
  return num;
}

function normalizeTimestamp(value, fallbackIso) {
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  return fallbackIso;
}

function toTimeMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const ms = Date.parse(String(value || ''));
  return Number.isFinite(ms) ? ms : 0;
}

export function normalizeFingerprint(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function computeAnchorKey({
  convId = '',
  kind = 'message',
  role = 'assistant',
  uri = '',
  quoteText = '',
  stepIndex = null,
  domIndex = null,
  fingerprint = '',
} = {}) {
  const safeKind = BOOKMARK_KIND_SET.has(kind) ? kind : (role === 'artifact' ? 'artifact' : 'message');
  const cleanUri = sanitizeText(uri, MAX_URI_LEN, { singleLine: true });
  const fp = normalizeFingerprint(fingerprint);
  const hash = crypto.createHash('sha256').update(fp).digest('hex').slice(0, 10);
  const stepPart = normalizeOptionalIndex(stepIndex);

  if (safeKind === 'artifact' && cleanUri) {
    const uriHash = crypto.createHash('sha256').update(cleanUri).digest('hex').slice(0, 12);
    return `${String(convId)}|artifact|uri:${uriHash}`;
  }
  if (safeKind === 'selection') {
    const selNorm = normalizeFingerprint(quoteText || fp);
    const selHash = crypto.createHash('sha256').update(selNorm).digest('hex').slice(0, 10);
    const scope = cleanUri
      ? `uri:${crypto.createHash('sha256').update(cleanUri).digest('hex').slice(0, 8)}`
      : (stepPart !== null ? `step:${stepPart}` : `dom:${normalizeOptionalIndex(domIndex) ?? ''}`);
    return `${String(convId)}|${String(role)}|sel:${scope}|${selHash}`;
  }
  if (stepPart !== null) {
    return `${String(convId)}|${String(role)}|step:${stepPart}|${hash}`;
  }
  if (fp) {
    return `${String(convId)}|${String(role)}|fp:${hash}`;
  }
  const domPart = normalizeOptionalIndex(domIndex);
  return `${String(convId)}|${String(role)}|dom:${domPart ?? ''}`;
}

function normalizeTagColor(raw, { strict = false, fallback = 'amber' } = {}) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: fallback };
  }
  if (typeof raw !== 'string') {
    return strict ? { ok: false, error: 'invalid_tag_color' } : { ok: true, value: fallback };
  }
  const low = raw.trim().toLowerCase();
  if (BOOKMARK_COLOR_SET.has(low)) {
    return { ok: true, value: low };
  }
  if (!strict && hasOwn(COLOR_ALIASES, low)) {
    return { ok: true, value: COLOR_ALIASES[low] };
  }
  return strict ? { ok: false, error: 'invalid_tag_color' } : { ok: true, value: fallback };
}

function normalizeAnchor(rawAnchor, flatInput, existingAnchor, convId, kind, excerpt) {
  const src = isPlainObject(rawAnchor) ? rawAnchor : Object.create(null);
  const prev = isPlainObject(existingAnchor) ? existingAnchor : Object.create(null);

  const rawRole = hasOwn(src, 'role')
    ? src.role
    : (hasOwn(flatInput, 'role') ? flatInput.role : (prev.role || (kind === 'artifact' ? 'artifact' : 'assistant')));
  const roleStr = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : '';
  const role = BOOKMARK_ROLE_SET.has(roleStr) ? roleStr : (kind === 'artifact' ? 'artifact' : 'assistant');

  const pickVal = (k) => (hasOwn(src, k) ? src[k] : (hasOwn(flatInput, k) ? flatInput[k] : prev[k]));

  const stepIndex = normalizeOptionalIndex(pickVal('stepIndex'));
  const turnIndex = normalizeOptionalIndex(pickVal('turnIndex'));
  const domIndex = normalizeOptionalIndex(pickVal('domIndex'));
  const scrollTop = normalizeOptionalIndex(pickVal('scrollTop'));
  const uri = sanitizeText(pickVal('uri'), MAX_URI_LEN, { singleLine: true });
  const quoteText = sanitizeText(pickVal('quoteText'), MAX_QUOTE_LEN, { trim: false });
  const convTitle = sanitizeText(
    hasOwn(src, 'convTitle')
      ? src.convTitle
      : (hasOwn(flatInput, 'convTitle')
        ? flatInput.convTitle
        : (hasOwn(flatInput, 'conversationTitle') ? flatInput.conversationTitle : prev.convTitle)),
    MAX_CONV_TITLE_LEN,
    { singleLine: true }
  );

  const fpRaw = pickVal('fingerprint');
  const fingerprint = sanitizeText(
    normalizeFingerprint(fpRaw !== undefined && fpRaw !== '' ? String(fpRaw) : (quoteText || excerpt || uri)),
    MAX_FP_LEN,
    { singleLine: true }
  );

  const anchorKey = computeAnchorKey({
    convId,
    kind,
    role,
    uri,
    quoteText,
    stepIndex,
    domIndex,
    fingerprint,
  });

  return {
    role,
    stepIndex,
    turnIndex,
    domIndex,
    scrollTop,
    uri,
    quoteText,
    fingerprint,
    convTitle,
    anchorKey,
  };
}

function cloneBookmark(bm) {
  return {
    id: bm.id,
    convId: bm.convId,
    kind: bm.kind,
    title: bm.title,
    excerpt: bm.excerpt,
    tagColor: bm.tagColor,
    note: bm.note,
    anchor: { ...bm.anchor },
    createdAt: bm.createdAt,
    updatedAt: bm.updatedAt,
  };
}

function compareByPosition(a, b) {
  const aStep = a.anchor?.stepIndex ?? null;
  const bStep = b.anchor?.stepIndex ?? null;
  if (aStep !== null && bStep !== null && aStep !== bStep) return aStep - bStep;
  if (aStep !== null && bStep === null) return -1;
  if (aStep === null && bStep !== null) return 1;

  const aDom = a.anchor?.domIndex ?? null;
  const bDom = b.anchor?.domIndex ?? null;
  if (aDom !== null && bDom !== null && aDom !== bDom) return aDom - bDom;
  if (aDom !== null && bDom === null) return -1;
  if (aDom === null && bDom !== null) return 1;

  const timeDiff = toTimeMs(a.createdAt) - toTimeMs(b.createdAt);
  if (timeDiff !== 0) return timeDiff;
  return String(a.id).localeCompare(String(b.id));
}

function compareByUpdatedDesc(a, b) {
  const diff = toTimeMs(b.updatedAt) - toTimeMs(a.updatedAt);
  if (diff !== 0) return diff;
  const cDiff = toTimeMs(b.createdAt) - toTimeMs(a.createdAt);
  if (cDiff !== 0) return cDiff;
  return String(a.id).localeCompare(String(b.id));
}

function compareByCreatedDesc(a, b) {
  const diff = toTimeMs(b.createdAt) - toTimeMs(a.createdAt);
  if (diff !== 0) return diff;
  return String(a.id).localeCompare(String(b.id));
}

function readJsonNoSymlink(filePath) {
  try {
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) {
      return { ok: false, exists: true, symlinkOrInvalid: true, data: null, mtimeMs: -1, size: -1 };
    }
    if (st.size <= 0) {
      return { ok: false, exists: true, data: null, mtimeMs: st.mtimeMs, size: st.size };
    }
    if (st.size > MAX_STORE_BYTES) {
      return { ok: false, exists: true, oversized: true, data: null, mtimeMs: st.mtimeMs, size: st.size };
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ok: true,
      exists: true,
      data: stripForbiddenKeysDeep(parsed),
      mtimeMs: st.mtimeMs,
      size: st.size,
    };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, exists: false, data: null, mtimeMs: -1, size: -1 };
    }
    return { ok: false, exists: true, data: null, mtimeMs: -1, size: -1 };
  }
}

export class BookmarksService {
  constructor(rootDirOrOpts = '') {
    const opts = typeof rootDirOrOpts === 'string'
      ? { rootDir: rootDirOrOpts }
      : (rootDirOrOpts && typeof rootDirOrOpts === 'object' ? rootDirOrOpts : {});
    this._rootDir = opts.rootDir ? path.resolve(opts.rootDir) : '';
    const maxCap = Number(opts.maxBookmarks);
    this._maxBookmarks = Number.isInteger(maxCap) && maxCap > 0 && maxCap <= 50000
      ? maxCap
      : DEFAULT_MAX_BOOKMARKS;
    this._now = typeof opts.now === 'function' ? opts.now : Date.now;
    this._cache = null;
  }

  setRootDir(dir) {
    const next = dir ? path.resolve(dir) : '';
    if (next !== this._rootDir) {
      this._rootDir = next;
      this._cache = null;
    }
  }

  getStorePath() {
    return this._rootDir ? path.join(this._rootDir, BOOKMARKS_FILENAME) : '';
  }

  _nowIso() {
    return new Date(this._now()).toISOString();
  }

  _normalizeRecord(input, existing = null, { strict = true } = {}) {
    if (!isPlainObject(input)) {
      return { ok: false, error: 'invalid_bookmark_payload' };
    }
    if (strict && hasForbiddenKeysDeep(input)) {
      return { ok: false, error: 'forbidden_property_name' };
    }

    const rawConvId = hasOwn(input, 'convId')
      ? input.convId
      : (hasOwn(input, 'conversationId') ? input.conversationId : existing?.convId);
    const convId = typeof rawConvId === 'string' ? rawConvId.trim() : '';
    if (!convId || !SAFE_CONV_ID_RE.test(convId)) {
      return { ok: false, error: 'invalid_conv_id' };
    }

    let id = existing?.id || '';
    if (!id && hasOwn(input, 'id') && input.id !== undefined && input.id !== null && input.id !== '') {
      if (typeof input.id !== 'string') return { ok: false, error: 'invalid_bookmark_id' };
      const trimmedId = input.id.trim();
      if (!SAFE_ID_RE.test(trimmedId)) return { ok: false, error: 'invalid_bookmark_id' };
      id = trimmedId;
    }
    if (!id) {
      id = crypto.randomUUID();
    }

    const rawKind = hasOwn(input, 'kind') ? input.kind : (existing?.kind || 'message');
    if (strict && rawKind !== undefined && rawKind !== null && rawKind !== '' && !BOOKMARK_KIND_SET.has(String(rawKind))) {
      return { ok: false, error: 'invalid_kind' };
    }
    const kind = BOOKMARK_KIND_SET.has(String(rawKind)) ? String(rawKind) : 'message';

    const rawColor = hasOwn(input, 'tagColor')
      ? input.tagColor
      : (hasOwn(input, 'color') ? input.color : existing?.tagColor);
    const colorRes = normalizeTagColor(rawColor, { strict, fallback: existing?.tagColor || 'amber' });
    if (!colorRes.ok) return colorRes;

    const rawTitle = hasOwn(input, 'title') ? input.title : existing?.title;
    if (strict && rawTitle !== undefined && rawTitle !== null && typeof rawTitle !== 'string') {
      return { ok: false, error: 'invalid_title' };
    }
    if (strict && typeof rawTitle === 'string' && rawTitle.length > MAX_TITLE_LEN * 4) {
      return { ok: false, error: 'title_too_long' };
    }
    const title = sanitizeText(rawTitle, MAX_TITLE_LEN, { singleLine: true });

    const rawExcerpt = hasOwn(input, 'excerpt') ? input.excerpt : existing?.excerpt;
    if (strict && rawExcerpt !== undefined && rawExcerpt !== null && typeof rawExcerpt !== 'string') {
      return { ok: false, error: 'invalid_excerpt' };
    }
    if (strict && typeof rawExcerpt === 'string' && rawExcerpt.length > MAX_EXCERPT_LEN * 4) {
      return { ok: false, error: 'excerpt_too_long' };
    }
    const excerpt = sanitizeText(rawExcerpt, MAX_EXCERPT_LEN, { trim: false });

    const rawNote = hasOwn(input, 'note') ? input.note : existing?.note;
    if (strict && rawNote !== undefined && rawNote !== null && typeof rawNote !== 'string') {
      return { ok: false, error: 'invalid_note' };
    }
    if (strict && typeof rawNote === 'string' && rawNote.length > MAX_NOTE_LEN * 4) {
      return { ok: false, error: 'note_too_long' };
    }
    const note = sanitizeText(rawNote, MAX_NOTE_LEN, { trim: true });

    if (hasOwn(input, 'anchor') && input.anchor !== undefined && input.anchor !== null && !isPlainObject(input.anchor)) {
      return { ok: false, error: 'invalid_anchor' };
    }
    const anchor = normalizeAnchor(input.anchor, input, existing?.anchor, convId, kind, excerpt);

    const nowIso = this._nowIso();
    const createdAt = existing
      ? existing.createdAt
      : normalizeTimestamp(input.createdAt, nowIso);
    const updatedAt = normalizeTimestamp(input.updatedAt, nowIso);

    return {
      ok: true,
      record: {
        id,
        convId,
        kind,
        title,
        excerpt,
        tagColor: colorRes.value,
        note,
        anchor,
        createdAt,
        updatedAt,
      },
    };
  }

  _readAll() {
    const storePath = this.getStorePath();
    if (!storePath) {
      return this._cache ? this._cache.items.map(cloneBookmark) : [];
    }
    try {
      const st = fs.lstatSync(storePath);
      if (st.isSymbolicLink() || !st.isFile()) {
        this._cache = null;
        return [];
      }
      if (this._cache && this._cache.mtimeMs === st.mtimeMs && this._cache.size === st.size) {
        return this._cache.items.map(cloneBookmark);
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        this._cache = null;
        return [];
      }
      this._cache = null;
      return [];
    }

    const loaded = readJsonNoSymlink(storePath);
    if (!loaded.ok || !loaded.data) {
      this._cache = null;
      return [];
    }
    const rawList = Array.isArray(loaded.data)
      ? loaded.data
      : (Array.isArray(loaded.data.bookmarks) ? loaded.data.bookmarks : []);
    const valid = [];
    const seenIds = new Set();
    for (let i = 0; i < rawList.length && valid.length < this._maxBookmarks; i += 1) {
      const res = this._normalizeRecord(rawList[i], null, { strict: false });
      if (res.ok && !seenIds.has(res.record.id)) {
        seenIds.add(res.record.id);
        valid.push(res.record);
      }
    }
    this._cache = { mtimeMs: loaded.mtimeMs, size: loaded.size, items: valid.map(cloneBookmark) };
    return valid;
  }

  _writeAll(items) {
    const storePath = this.getStorePath();
    if (!storePath) {
      this._cache = { mtimeMs: -1, size: -1, items: items.map(cloneBookmark) };
      return;
    }
    assertNotSymlinkSync(this._rootDir, 'bookmarks root directory');
    assertNotSymlinkSync(storePath, 'bookmarks store file');
    const payload = {
      schemaVersion: 1,
      updatedAt: this._nowIso(),
      bookmarks: items,
    };
    writeFileAtomicSync(storePath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
    try {
      const st = fs.lstatSync(storePath);
      this._cache = { mtimeMs: st.mtimeMs, size: st.size, items: items.map(cloneBookmark) };
    } catch {
      this._cache = null;
    }
  }

  list(params = {}) {
    const opts = isPlainObject(params) ? params : {};
    let items = this._readAll();

    const convId = typeof opts.convId === 'string'
      ? opts.convId.trim()
      : (typeof opts.conversationId === 'string' ? opts.conversationId.trim() : '');
    if (convId) {
      items = items.filter((b) => b.convId === convId);
    }

    const rawColor = typeof opts.tagColor === 'string'
      ? opts.tagColor.trim().toLowerCase()
      : (typeof opts.color === 'string' ? opts.color.trim().toLowerCase() : '');
    if (rawColor && rawColor !== 'all') {
      const mapped = hasOwn(COLOR_ALIASES, rawColor) ? COLOR_ALIASES[rawColor] : rawColor;
      if (BOOKMARK_COLOR_SET.has(mapped)) {
        items = items.filter((b) => b.tagColor === mapped);
      }
    }

    const kind = typeof opts.kind === 'string' ? opts.kind.trim().toLowerCase() : '';
    if (kind && kind !== 'all' && BOOKMARK_KIND_SET.has(kind)) {
      items = items.filter((b) => b.kind === kind);
    }

    const query = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';
    if (query) {
      items = items.filter((b) => (
        b.title.toLowerCase().includes(query) ||
        b.note.toLowerCase().includes(query) ||
        b.excerpt.toLowerCase().includes(query) ||
        (b.anchor?.quoteText && b.anchor.quoteText.toLowerCase().includes(query)) ||
        (b.anchor?.uri && b.anchor.uri.toLowerCase().includes(query)) ||
        (b.anchor?.convTitle && b.anchor.convTitle.toLowerCase().includes(query)) ||
        b.convId.toLowerCase().includes(query)
      ));
    }

    const sort = typeof opts.sort === 'string' ? opts.sort.trim() : (convId ? 'position' : 'updatedAt');
    if (sort === 'position') {
      items.sort(compareByPosition);
    } else if (sort === 'createdAt') {
      items.sort(compareByCreatedDesc);
    } else {
      items.sort(compareByUpdatedDesc);
    }

    return {
      ok: true,
      bookmarks: items.map(cloneBookmark),
      total: items.length,
    };
  }

  upsert(input) {
    if (!isPlainObject(input)) {
      return { ok: false, error: 'invalid_bookmark_payload' };
    }
    if (hasForbiddenKeysDeep(input)) {
      return { ok: false, error: 'forbidden_property_name' };
    }

    const items = this._readAll();
    let idx = -1;
    if (typeof input.id === 'string' && input.id.trim()) {
      const targetId = input.id.trim();
      idx = items.findIndex((b) => b.id === targetId);
    }

    const existingById = idx >= 0 ? items[idx] : null;
    const preCheck = this._normalizeRecord(input, existingById, { strict: true });
    if (!preCheck.ok) return preCheck;

    let finalRecord = preCheck.record;
    if (idx === -1) {
      const anchorIdx = items.findIndex((b) => b.anchor?.anchorKey && b.anchor.anchorKey === finalRecord.anchor.anchorKey);
      if (anchorIdx >= 0) {
        idx = anchorIdx;
        const merged = this._normalizeRecord(input, items[anchorIdx], { strict: true });
        if (!merged.ok) return merged;
        finalRecord = merged.record;
      }
    }

    if (idx >= 0) {
      items[idx] = finalRecord;
    } else {
      if (items.length >= this._maxBookmarks) {
        return { ok: false, error: 'max_bookmarks_reached', maxBookmarks: this._maxBookmarks };
      }
      items.push(finalRecord);
    }

    try {
      this._writeAll(items);
    } catch (err) {
      return { ok: false, error: err?.message || 'write_failed' };
    }

    return {
      ok: true,
      created: idx === -1,
      bookmark: cloneBookmark(finalRecord),
      total: items.length,
    };
  }

  delete(idOrParams) {
    const id = typeof idOrParams === 'string'
      ? idOrParams.trim()
      : (isPlainObject(idOrParams) && typeof idOrParams.id === 'string' ? idOrParams.id.trim() : '');
    if (!id || !SAFE_ID_RE.test(id)) {
      return { ok: false, error: 'invalid_bookmark_id' };
    }
    const items = this._readAll();
    const next = items.filter((b) => b.id !== id);
    if (next.length === items.length) {
      return { ok: true, deleted: false, id, total: items.length };
    }
    try {
      this._writeAll(next);
    } catch (err) {
      return { ok: false, error: err?.message || 'write_failed' };
    }
    return { ok: true, deleted: true, id, total: next.length };
  }

  clearConv(convIdOrParams) {
    const convId = typeof convIdOrParams === 'string'
      ? convIdOrParams.trim()
      : (isPlainObject(convIdOrParams)
        ? String(convIdOrParams.convId || convIdOrParams.conversationId || '').trim()
        : '');
    if (!convId || !SAFE_CONV_ID_RE.test(convId)) {
      return { ok: false, error: 'invalid_conv_id' };
    }
    const items = this._readAll();
    const next = items.filter((b) => b.convId !== convId);
    const removedCount = items.length - next.length;
    if (removedCount > 0) {
      try {
        this._writeAll(next);
      } catch (err) {
        return { ok: false, error: err?.message || 'write_failed' };
      }
    }
    return { ok: true, convId, removedCount, total: next.length };
  }

  exportBookmarks(params = {}) {
    const opts = isPlainObject(params) ? params : {};
    const formatRaw = typeof opts.format === 'string' ? opts.format.trim().toLowerCase() : 'markdown';
    const format = formatRaw === 'json' ? 'json' : (formatRaw === 'md' || formatRaw === 'markdown' ? 'markdown' : '');
    if (!format) {
      return { ok: false, error: 'invalid_export_format' };
    }

    const convId = typeof opts.convId === 'string'
      ? opts.convId.trim()
      : (typeof opts.conversationId === 'string' ? opts.conversationId.trim() : '');
    const listed = this.list({
      ...(convId ? { convId, sort: 'position' } : { sort: 'updatedAt' }),
      tagColor: opts.tagColor || opts.color,
      kind: opts.kind,
      query: opts.query,
    });
    const items = listed.bookmarks;

    if (format === 'json') {
      const payload = {
        schemaVersion: 1,
        exportedAt: this._nowIso(),
        count: items.length,
        bookmarks: items,
      };
      return {
        ok: true,
        format: 'json',
        mimeType: 'application/json',
        fileName: convId ? `bookmarks-${convId.slice(0, 24)}.json` : 'obsidian-prism-plus-bookmarks.json',
        count: items.length,
        content: `${JSON.stringify(payload, null, 2)}\n`,
      };
    }

    const lines = ['# Obsidian Prism Plus Bookmarks', ''];
    if (items.length === 0) {
      lines.push('_No bookmarks saved._', '');
      return {
        ok: true,
        format: 'markdown',
        mimeType: 'text/markdown',
        fileName: convId ? `bookmarks-${convId.slice(0, 24)}.md` : 'obsidian-prism-plus-bookmarks.md',
        count: 0,
        content: lines.join('\n'),
      };
    }

    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.convId)) {
        groups.set(item.convId, {
          convId: item.convId,
          convTitle: item.anchor?.convTitle || item.convId,
          latestAt: toTimeMs(item.updatedAt),
          items: [],
        });
      }
      const grp = groups.get(item.convId);
      if (item.anchor?.convTitle && grp.convTitle === grp.convId) {
        grp.convTitle = item.anchor.convTitle;
      }
      const ts = toTimeMs(item.updatedAt);
      if (ts > grp.latestAt) grp.latestAt = ts;
      grp.items.push(item);
    }

    const sortedGroups = [...groups.values()].sort((a, b) => b.latestAt - a.latestAt);
    for (const grp of sortedGroups) {
      grp.items.sort(compareByPosition);
      const heading = grp.convTitle && grp.convTitle !== grp.convId
        ? `${grp.convTitle} (\`${grp.convId}\`)`
        : `\`${grp.convId}\``;
      lines.push(`## ${heading}`, '');
      grp.items.forEach((b, i) => {
        const roleLabel = b.anchor?.role === 'user' ? 'User' : (b.anchor?.role === 'artifact' ? 'Document' : 'Assistant');
        const kindTag = b.kind === 'selection' ? ' (Snippet)' : (b.kind === 'artifact' ? ' (Artifact)' : '');
        const titlePart = b.title ? ` **${b.title}**` : '';
        lines.push(`### ${i + 1}. [${b.tagColor}] ${roleLabel}${kindTag}${titlePart}`, '');
        if (b.anchor?.uri) lines.push(`- Source: \`${b.anchor.uri}\``);
        if (b.note) lines.push(`- Note: ${b.note}`);
        lines.push(`- Saved: ${b.updatedAt}`, '');
        const bodyText = b.anchor?.quoteText || b.excerpt;
        if (bodyText) {
          for (const line of String(bodyText).split(/\r?\n/)) {
            lines.push(`> ${line}`);
          }
          lines.push('');
        }
      });
    }

    return {
      ok: true,
      format: 'markdown',
      mimeType: 'text/markdown',
      fileName: convId ? `bookmarks-${convId.slice(0, 24)}.md` : 'obsidian-prism-plus-bookmarks.md',
      count: items.length,
      content: lines.join('\n'),
    };
  }

  getStats(params = {}) {
    const opts = isPlainObject(params) ? params : {};
    const convId = typeof opts.convId === 'string'
      ? opts.convId.trim()
      : (typeof opts.conversationId === 'string' ? opts.conversationId.trim() : '');
    const items = this._readAll();

    const byColor = Object.create(null);
    for (const c of BOOKMARK_COLORS) byColor[c] = 0;
    const byKind = Object.create(null);
    for (const k of BOOKMARK_KINDS) byKind[k] = 0;

    const convSet = new Set();
    let currentConvCount = 0;
    for (const b of items) {
      convSet.add(b.convId);
      if (convId && b.convId === convId) currentConvCount += 1;
      if (hasOwn(byColor, b.tagColor)) byColor[b.tagColor] += 1;
      if (hasOwn(byKind, b.kind)) byKind[b.kind] += 1;
    }

    return {
      ok: true,
      total: items.length,
      currentConvCount,
      conversationCount: convSet.size,
      maxBookmarks: this._maxBookmarks,
      byColor: { ...byColor },
      byKind: { ...byKind },
    };
  }

  handleRpc(subAction, params = {}) {
    const act = typeof subAction === 'string' ? subAction.trim() : '';
    const p = isPlainObject(params) ? params : {};
    switch (act) {
      case 'list':
        return this.list(p);
      case 'upsert':
        return this.upsert(isPlainObject(p.bookmark) ? p.bookmark : p);
      case 'delete':
        return this.delete(p);
      case 'clear-conv':
        return this.clearConv(p);
      case 'export':
        return this.exportBookmarks(p);
      case 'get-stats':
        return this.getStats(p);
      default:
        return { ok: false, error: `unknown_bookmarks_action:${act || 'empty'}` };
    }
  }
}

export function createBookmarksService(opts = {}) {
  return new BookmarksService(opts);
}
