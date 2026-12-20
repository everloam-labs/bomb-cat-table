import express from 'express';
import { iceConfig } from '../shared/ice.mjs';

function publicIceServers(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return iceConfig(
      list.flatMap((item) => {
        const urls = item?.urls;
        const stun = (url) => typeof url === 'string' && /^stuns?:/i.test(url);
        if (!Array.isArray(urls)) return stun(urls) ? [{ urls }] : [];
        const safe = urls.filter(stun);
        return safe.length ? [{ urls: safe }] : [];
      }),
    );
  } catch {
    return iceConfig();
  }
}

export function createApi(ai, registry) {
  const app = express();
  app.disable('x-powered-by');
  const iceServers = publicIceServers(process.env.RTC_ICE_SERVERS);

  app.use((req, res, next) => {
    try {
      const pathname = decodeURIComponent(req.path);
      if (pathname.includes('\0')) return res.sendStatus(400);
      if (pathname.split(/[\\/]/).includes('..')) return res.sendStatus(404);
    } catch {
      return res.sendStatus(400);
    }
    next();
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/rtc-config', (req, res) => {
    if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ ok: false });
    res.json({ iceServers });
  });
  app.get('/api/health', (_req, res) => res.json({ ok: true, online: true, rooms: registry.size }));
  app.post('/api/rooms', (_req, res) => res.json({ ok: true, code: registry.open().room.code }));
  app.get('/api/rooms/:code', (req, res) => {
    const info = registry.get(req.params.code);
    if (!info) return res.status(404).json({ ok: false, error: '房间不存在' });
    res.json({ ok: true, ...info });
  });
  app.use(ai.handle);
  app.use('/api', (_req, res) => res.status(404).json({ ok: false }));
  return app;
}
