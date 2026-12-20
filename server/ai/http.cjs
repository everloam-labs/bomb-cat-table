'use strict';
const express = require('express');

function createAiHttp({ validRound, roomRound, fallback, status, decide, traces, recordOutcome }) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/api/ai-status', (_req, res) => res.json(status()));
  app.get('/api/ai-trace', (req, res) => {
    const id = req.query.roundId;
    if (!validRound(id)) return res.status(400).json(fallback);
    if (req.get('sec-fetch-site') === 'cross-site' || roomRound(id)) {
      return res.status(403).json(fallback);
    }
    // The client sends only the public finishing order. A replay seed is private.
    const trace = traces.get(id);
    const order = req.get('x-final-seats') || '';
    if (
      !trace ||
      !/^\d{2,8}$/.test(order) ||
      order.split('').sort().join('') !== '01234567'.slice(0, trace.n)
    ) {
      return res.status(404).json(fallback);
    }
    recordOutcome(id, Array.from(order, Number), Number(order.at(-1)));
    res.json({ aiTrace: trace.steps });
  });
  app.post(
    '/api/ai-decide',
    (req, res, next) => {
      if (req.get('sec-fetch-site') === 'cross-site' || !req.is('application/json')) {
        return res.status(403).json(fallback);
      }
      next();
    },
    express.json({ limit: 16384, inflate: false }),
    async (req, res) => {
      const ctrl = new AbortController();
      res.once('close', () => ctrl.abort());
      const result = await decide(req.body, ctrl.signal, req.socket.remoteAddress);
      if (!res.destroyed) res.status(result.reason === 'model' ? 400 : 200).json(result);
    },
    (error, _req, res, next) => {
      if (res.headersSent) return next(error);
      if (!res.destroyed) res.status(error.type === 'entity.too.large' ? 413 : 400).json(fallback);
    },
  );
  return app;
}

module.exports = { createAiHttp };
