'use strict';

const { API_BASE } = require('../config.js');
const { clean } = require('../core/ai-personas.js');

const FALLBACK = Object.freeze({ fallback: true });
// Match the public/acting-seat projection produced by ai-personas.payload.
// Do not accidentally serialize game state, other hands or transport tokens.
const DECISION_FIELDS = ['roundId', 'model', 'persona', 'seatName', 'phase', 'knownTop',
  'recentQuips', 'myDueTurns', 'underAttack', 'bombRisk', 'playerEmote', 'myHand',
  'recentEvents', 'publicClues', 'tableChat', 'myPlantedBomb', 'discardCounts', 'grudge',
  'publicPlayers', 'trends'];
function decisionPayload(data) {
  const result = {};
  for (const key of DECISION_FIELDS) if (Object.hasOwn(data, key)) result[key] = data[key];
  result.legalActions = data.legalActions.map(action => ({ index: action?.index, desc: action?.desc }));
  return result;
}

const TRACE_PHASES = new Set(['turn', 'defuse', 'reaction', 'emote_reply']);
const text = (v, cap = 96) => typeof v === 'string' ? v.trim().slice(0, cap) : '';
function projectTrace(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.slice(-40).filter(entry => entry && TRACE_PHASES.has(entry.phase)).map(entry => ({
    seatName: text(entry.seatName, 24),
    personaTitle: text(entry.personaTitle, 24),
    phase: entry.phase,
    thought: text(entry.thought, 96),
    decision: text(entry.decision, 96),
    quip: clean(entry.quip || ''),
    ms: Number.isFinite(entry.ms) ? Math.max(0, Math.round(entry.ms)) : 0,
  }));
}

function createAiClient(adapter, { apiBase = API_BASE, normalMs = 4800, fastMs = 2600 } = {}) {
  async function status() {
    try {
      const result = await adapter.request({ url: apiBase + '/api/ai-status', timeout: 3000 });
      if (result.status === 200 && result.data?.available === true) {
        return { available: true, models: Array.isArray(result.data.models) ?
          result.data.models.filter(model => typeof model === 'string') : [] };
      }
    } catch { /* Offline clients use the existing local rules. */ }
    return { available: false, models: [] };
  }

  async function decide(payload, { fast = payload?.phase === 'reaction' } = {}) {
    const actions = payload?.legalActions;
    if (!Array.isArray(actions) || !actions.length) return FALLBACK;
    try {
      const result = await adapter.request({
        url: apiBase + '/api/ai-decide', method: 'POST', data: decisionPayload(payload),
        headers: { 'Content-Type': 'application/json' }, timeout: fast ? fastMs : normalMs,
      });
      const value = result.data;
      if (result.status !== 200) return FALLBACK;
      if (value?.fallback) return value.reason === 'round_budget' ? { fallback: true, reason: 'round_budget' } : FALLBACK;
      const actionIndex = value?.actionIndex;
      if (!Number.isInteger(actionIndex) || actions[actionIndex]?.index !== actionIndex) return FALLBACK;
      return { actionIndex, quip: clean(value?.quip || '') };
    } catch { return FALLBACK; }
  }

  async function trace(roundId, finalSeats) {
    const order = Array.isArray(finalSeats) ? finalSeats.join('') : String(finalSeats ?? '');
    if (typeof roundId !== 'string' || !roundId || !/^\d{2,8}$/.test(order) ||
      order.split('').sort().join('') !== '01234567'.slice(0, order.length)) return [];
    try {
      const result = await adapter.request({
        url: apiBase + '/api/ai-trace?roundId=' + encodeURIComponent(roundId),
        headers: { 'X-Final-Seats': order, 'Cache-Control': 'no-store' }, timeout: 3000,
      });
      if (result.status === 200) return projectTrace(result.data?.aiTrace);
    } catch { /* Expired traces and offline play are expected. */ }
    return [];
  }

  return { status, decide, trace };
}

module.exports = { createAiClient, projectTrace };
