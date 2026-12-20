'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
function traceWriter(file) {
  let pending = Promise.resolve();
  const cap = 20 * 1024 * 1024;
  function append(row) {
    if (!file) return;
    const line = JSON.stringify(row) + '\n';
    pending = pending
      .then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true });
        const size = await fs.stat(file).then(
          (s) => s.size,
          (e) => (e.code === 'ENOENT' ? 0 : Infinity),
        );
        if (size + Buffer.byteLength(line) <= cap) await fs.appendFile(file, line, { mode: 0o600 });
      })
      .catch(() => {});
  }
  return { append, flush: () => pending };
}

function createTraces({ traceLogPath, validRound, roomRound, now }) {
  const log = traceWriter(traceLogPath),
    finished = new Set();
  function recordOutcome(roundId, finalOrder, winnerSeat) {
    if (
      !traceLogPath ||
      !validRound(roundId) ||
      finished.has(roundId) ||
      !Array.isArray(finalOrder) ||
      finalOrder.length < 2 ||
      finalOrder.length > 8 ||
      !finalOrder.every(Number.isInteger) ||
      finalOrder.at(-1) !== winnerSeat ||
      [...finalOrder].sort().join('') !== '01234567'.slice(0, finalOrder.length)
    )
      return;
    finished.add(roundId);
    if (finished.size > 5000) finished.delete(finished.values().next().value);
    log.append({ type: 'outcome', ts: now(), roundId, finalOrder, winnerSeat });
  }
  // Keep summaries separate from the rate-limit map. Room IDs are never HTTP capabilities.
  const traces = new Map();
  function record(id, model, context, index, summary, quip, ms) {
    const steps = traces.get(id)?.steps || [];
    const thought =
      typeof summary === 'string'
        ? summary
            .replace(/[<>\r\n]/g, '')
            .trim()
            .slice(0, 80)
        : '';
    steps.push({
      seatName: context.seatName,
      personaTitle: context.persona.split('，')[0],
      phase: context.phase,
      thought,
      decision: context.legalActions[index].desc,
      quip,
      ms: Math.max(0, Math.round(ms)),
    });
    log.append({
      type: 'decision',
      ts: now(),
      roundId: id,
      model,
      context,
      actionIndex: index,
      ...steps.at(-1),
    });
    if (steps.length > 30) steps.shift();
    traces.delete(id);
    traces.set(id, { steps, n: context.publicPlayers.length });
    if (traces.size > 100) traces.delete(traces.keys().next().value);
  }
  function roomTrace(id) {
    return roomRound(id) ? (traces.get(id)?.steps || []).map((step) => ({ ...step })) : [];
  }
  return { traces, record, recordOutcome, roomTrace, flushTraces: log.flush };
}
module.exports = { createTraces };
