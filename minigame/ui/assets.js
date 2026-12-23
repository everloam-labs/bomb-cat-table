'use strict';

// Manifest paths are relative to the minigame project root; wx image loading is injected.
function createAssetPool({ createImage, manifest = {}, onChange = () => {} } = {}) {
  if (typeof createImage !== 'function') throw new TypeError('createImage must be provided');
  const cache = new Map();
  let revision = 0, pendingReads = 0;
  const group = { card: 'cards', avatar: 'avatars', emote: 'emotes' };
  function resolve(kind, id) {
    const key = group[kind] || kind;
    const entry = id == null ? manifest[key] : manifest[key]?.[id];
    return typeof entry === 'string' ? entry : entry?.path;
  }
  function load(path, visible = true) {
    if (!path) return null;
    if (cache.has(path)) {
      const item = cache.get(path);
      if (visible) item.visible = true;
      return item;
    }
    const item = { visible, status: 'pending', image: null, promise: null };
    cache.set(path, item);
    item.promise = new Promise(resolveLoad => {
      let image;
      try { image = createImage(); } catch {}
      if (!image) { item.status = 'missing'; resolveLoad(null); return; }
      function settle(ok) {
        if (item.status !== 'pending') return;
        item.status = ok ? 'ready' : 'missing';
        item.image = ok ? image : null;
        image.onload = image.onerror = null;
        resolveLoad(item.image);
        // A silent warm-up never wakes the table. Joining a pending request
        // from a visible layer promotes it to a normal image read.
        if (item.visible) {
          revision++;
          onChange(path, item.status);
        }
      }
      image.onload = () => settle(true);
      image.onerror = () => settle(false);
      try { image.src = path; } catch { settle(false); }
    });
    return item;
  }
  function imageFor(kind, id) {
    const entry = load(resolve(kind, id));
    if (entry?.status === 'pending') ++pendingReads;
    return entry?.image || null;
  }
  function status(kind, id) {
    const path = resolve(kind, id);
    return !path ? 'missing' : cache.get(path)?.status || 'idle';
  }
  function preload(entries, onProgress = () => {}) {
    const paths = [...new Set(entries.map(entry => Array.isArray(entry)
      ? resolve(entry[0], entry[1]) : typeof entry === 'object' ? entry?.path : entry).filter(Boolean))];
    let done = 0;
    if (!paths.length) onProgress({ done, total: 0, progress: 1 });
    return Promise.all(paths.map(path => load(path).promise.then(image => {
      ++done;
      onProgress({ path, done, total: paths.length, progress: done / paths.length, loaded: !!image });
      return image;
    })));
  }
  function warm(kind, id) {
    load(resolve(kind, id), false);
  }
  return { resolve, imageFor, status, preload, warm, get revision() { return revision; }, get pendingReads() { return pendingReads; } };
}

module.exports = { createAssetPool };
