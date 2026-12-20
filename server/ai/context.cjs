'use strict';
const { z } = require('zod');
const { discardKeys } = require('../../dist/ai-personas.js');
const { keys, name, names, count: cardCount } = require('../../dist/engine.js');

// Old solo saves can still use the larger original deck.
const handLimit = Math.max(
  ...[false, true].map((legacy) =>
    keys.reduce((total, key) => total + cardCount(key, names.length, legacy), 0),
  ),
);

const label = z.string().max(128);
const count = z.int().min(0).max(150);
const trends = z.strictObject({
  stage: z.enum(['early', 'mid', 'late']),
  bombPct: count.max(100),
  myDefuseCount: count,
  myNopeCount: count,
  myEscapeCount: count,
  topThreat: z.enum(['known_bomb', 'known_safe', 'suspected_bomb', 'unknown']),
  richestOpponent: label,
  fragileOpponent: label,
});
const publicPlayer = z.object({
  name: label,
  alive: z.boolean(),
  count,
  defused: count,
  due: count,
  noDefuseSeen: z.boolean().optional(),
  publicHand: z
    .array(z.enum(keys.map(name)))
    .max(handLimit)
    .optional(),
});
const action = z.object({ index: count, desc: label });
const grudge = z.object({ name: label, steals: count, attacks: count, nopes: count });
const discarded = z.object(Object.fromEntries(discardKeys.map((key) => [key, count.optional()])));

// Zod strips every field outside the projection, including hidden hands and the deck.
const context = z.object({
  trends: trends.optional(),
  persona: label,
  seatName: label,
  phase: z.enum(['turn', 'reaction', 'defuse', 'emote_reply']),
  knownTop: z.array(label).max(3).default([]),
  recentQuips: z.array(label).max(3).default([]),
  myDueTurns: count.max(20).default(0),
  underAttack: z.boolean().default(false),
  bombRisk: z.object({ remaining: count, bombs: count, probability: z.number() }),
  playerEmote: label.default(''),
  myHand: z.array(label).max(handLimit),
  recentEvents: z.array(label).max(6),
  publicClues: z.array(label).max(4).default([]),
  tableChat: z.array(label.max(64)).max(3).default([]),
  myPlantedBomb: count.nullish(),
  discardCounts: discarded.default({}),
  grudge: z.array(grudge).max(7).default([]),
  publicPlayers: z.array(publicPlayer).max(8),
  legalActions: z
    .array(action)
    .min(1)
    .max(48)
    .refine((items) => items.every((item, index) => item.index === index)),
});

function project(data) {
  const result = context.safeParse(data);
  return result.success ? result.data : null;
}

module.exports = { project };
