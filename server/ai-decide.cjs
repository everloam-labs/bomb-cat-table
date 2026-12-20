'use strict';
const path = require('node:path');
const { models, clean, roundBudget } = require('../dist/ai-personas.js');
const serverModels = [...models, 'openai/gpt-6.2-sol', 'deepseek-chat'];
const { createAiHttp } = require('./ai/http.cjs');
const { createTraces } = require('./ai/trace.cjs');
const { complete, endpoint, parseDecision, prompt } = require('./ai/completion.cjs');
const { project } = require('./ai/context.cjs');
const fallback = { fallback: true };
const validRound = (id) => typeof id === 'string' && /^[-.\w:]{1,96}$/.test(id);
const roomRound = (id) => id.startsWith('room-');

function createAI({
  env = process.env,
  request = globalThis.fetch,
  now = Date.now,
  timeoutMs = 4800,
  traceLogPath = env.AI_TRACE_LOG_PATH === undefined &&
  env === process.env &&
  request === globalThis.fetch &&
  !process.env.NODE_TEST_CONTEXT
    ? path.join(__dirname, '..', 'data', 'ai-traces.jsonl')
    : env.AI_TRACE_LOG_PATH,
} = {}) {
  const { traces, record, recordOutcome, roomTrace, flushTraces } = createTraces({
    traceLogPath,
    validRound,
    roomRound,
    now,
  });
  const url = endpoint(env.OPENAI_BASE_URL || undefined);
  const key = url && (env.OPENAI_PLATFORM_API_KEY || env.OPENAI_API_KEY);
  const safeText = (value) =>
    typeof value === 'string' &&
    [key, env.OPENAI_RELAY_SHARED_SECRET].some((secret) => secret && value.includes(secret))
      ? ''
      : value;
  const defaultModel = serverModels.includes(env.OPENAI_AI_MODEL) ? env.OPENAI_AI_MODEL : models[0];
  const rounds = new Map(),
    clients = new Map(),
    times = [];
  const status = () => ({ available: !!key, models });
  async function decide(data, signal, ip = 'local') {
    const { model: requested, roundId } = data || {};
    if (!models.includes(requested)) return { fallback: true, reason: 'model' };
    const model = requested === models[0] ? defaultModel : requested;
    if (!key || signal?.aborted) return fallback;
    if (!validRound(roundId) || (roomRound(roundId) && !ip.startsWith('room:'))) return fallback;
    const context = project(data);
    if (!context) return fallback;
    const time = now(),
      round = rounds.get(roundId);
    if (round?.calls >= roundBudget) return { fallback: true, reason: 'round_budget' };
    const cutoff = time - 60000,
      client = clients.get(ip) || [];
    for (const window of [times, client]) {
      while (window.length && window[0] <= cutoff) window.shift();
    }
    if (times.length >= 35 || client.length >= 25) return { fallback: true, reason: 'rate_limit' };
    times.push(time);
    client.push(time);
    clients.set(ip, client);
    // Only admitted requests allocate a bucket. A live bucket implies a global slot.
    if (clients.size > 1000)
      for (const [address, hits] of clients) if (hits.at(-1) <= cutoff) clients.delete(address);
    rounds.set(roundId, { calls: (round?.calls || 0) + 1, last: time });
    if (rounds.size > 5000)
      for (const [id, r] of rounds) if (time - r.last > 86400000) rounds.delete(id);
    try {
      const decision = await complete({
        request,
        url,
        env,
        key,
        model,
        context,
        signal,
        timeoutMs,
      });
      if (!decision) return fallback;
      const { actionIndex, quip, thought } = decision;
      if (signal?.aborted || !Number.isInteger(actionIndex) || !context.legalActions[actionIndex])
        return fallback;
      const line = clean(safeText(quip)),
        spoken = context.recentQuips.includes(line) ? '' : line;
      record(
        roundId,
        model,
        context,
        actionIndex,
        safeText(thought),
        context.phase === 'reaction' && !actionIndex ? '' : spoken,
        now() - time,
      );
      return { actionIndex, quip: spoken };
    } catch {
      return fallback;
    }
  }
  const handle = createAiHttp({
    validRound,
    roomRound,
    fallback,
    status,
    decide,
    traces,
    recordOutcome,
  });
  return { handle, status, decide, roomTrace, recordOutcome, flushTraces };
}
module.exports = { createAI, project, prompt, parseDecision, endpoint };
