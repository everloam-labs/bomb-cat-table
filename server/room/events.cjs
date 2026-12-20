'use strict';

const { name } = require('../../dist/engine.js');
const brain = require('../../dist/ai-personas.js');
function createEvents(room, ai) {
  // Record semantic metadata so each seat sees personalized, leak-free Chinese text
  function handIds() {
    return new Set(room.game.s.p[room.game.s.actor].h.map((c) => c.id));
  }

  function captureEventMeta(prevSerial, beforePending, beforeHand, depth) {
    if (!room.game || room.game.s.serial === prevSerial) return;
    const e = room.game.s.event;
    if (!e) return;
    brain.remember(room.game.s, beforePending, depth);
    if (e.mode === 'defuse') {
      room.game.s.p[e.who].defusedCount++;
      room.roomStamps[e.who].add('save');
    }
    if (e.mode === 'steal' || e.mode === 'reclaim') room.roomStamps[e.who].add('combo');
    if (room.game.s.winner !== null) {
      room.roomStamps[room.game.s.winner].add('last');
      ai?.recordOutcome?.(
        room.roundKey,
        [...room.game.s.dead, room.game.s.winner],
        room.game.s.winner,
      );
    }
    if (e.mode === 'nope') room.game.s.p[e.who].nopeCount++;
    const q = room.game.s.pending || beforePending;
    // The active player receives all three kinds of transfers, including gifts.
    const recipient = e.mode === 'gift' ? q?.source : e.who;
    const gained = ['draw', 'gift', 'steal'].includes(e.mode)
      ? room.game.s.p[recipient].h.find((c) => !beforeHand.has(c.id))
      : null;
    room.eventMeta.set(e.num, {
      mode: e.mode,
      who: e.who,
      faces: e.faces ? e.faces.slice() : [],
      privateType: gained?.type || e.privateType || null,
      source: q?.source ?? null,
      target: q?.target ?? null,
      key: q?.key ?? null,
      title: q?.title ?? null,
      wanted: q?.wanted ?? null,
      negated: !!q?.negated,
      dir: room.game.s.dir,
      remaining: room.game.s.deck.length,
      due: room.game.s.due,
      topLen: q?.top?.length ?? (room.game.s.p[e.who]?.known?.length || 3),
      rawText: e.text,
    });
  }

  function formatEventForViewer(e, viewerSeat) {
    const m = room.eventMeta.get(e.num);
    const whoName = (idx) =>
      idx === viewerSeat ? '你' : room.seats[idx]?.name || '玩家' + (idx + 1);
    if (!m) return whoName(e.who) + '已行动';
    if (m.kind === 'deal') return m.n + ' 人入座，' + m.bombs + ' 张炸弹已混入牌库';
    const actor = whoName(m.who);
    const tgt = m.target != null ? whoName(m.target) : '';
    const src = m.source != null ? whoName(m.source) : '';
    switch (m.mode) {
      case 'play': {
        const eff = m.key === 'triple' && m.wanted ? '，要「' + name(m.wanted) + '」' : '';
        return (
          actor +
          (m.target != null ? '对' + tgt : '') +
          '打出「' +
          (m.title || name(m.key)) +
          '」' +
          eff
        );
      }
      case 'nope':
        return (
          actor +
          (m.negated ? '用「否决」拦下「' + m.title + '」' : '用「否决」恢复「' + m.title + '」')
        );
      case 'cancel':
        return actor + '的「' + m.title + '」被否决拦下';
      case 'attack':
        return actor + '要连打 ' + m.due + ' 个回合';
      case 'peek':
        return actor + '看了顶部 ' + m.topLen + ' 张牌';
      case 'arrange':
        return actor + '正在重排顶部的牌';
      case 'arranged':
        return actor + '已重新排好顶部 ' + m.topLen + ' 张';
      case 'reverse':
        return actor + '打出「反转」，方向改为' + (m.dir === 1 ? '顺' : '逆') + '时针！';
      case 'swap_tb':
        return actor + '施展「乾坤颠倒」，' + (m.remaining < 2 ? '牌序不变' : '牌顶与牌底已对调！');
      case 'swap_hand':
        return actor + '与' + tgt + '互换了全部手牌！';
      case 'catomic':
        return actor + '发动「聚雷术」，所有炸弹已齐聚牌顶！';
      case 'shuffle':
        return actor + '洗乱了牌库';
      case 'offer':
        return actor + '要选一张牌给' + src;
      case 'reclaim-ready':
        return actor + '可从弃牌堆拿回一张牌';
      case 'reclaim':
        return actor + '从弃牌堆拿回「' + name(m.faces[0]) + '」';
      case 'steal': {
        const visible = m.who === viewerSeat || m.target === viewerSeat;
        const cardName = visible && m.privateType ? '「' + name(m.privateType) + '」' : '一张牌';
        return actor + '从' + tgt + '拿到' + cardName;
      }
      case 'gift': {
        const visible = m.who === viewerSeat || m.source === viewerSeat;
        const cardName = visible && m.privateType ? '「' + name(m.privateType) + '」' : '一张牌';
        return actor + '给了' + src + cardName;
      }
      case 'draw': {
        const fromBottom = m.rawText.includes('底部');
        if (m.who === viewerSeat && m.privateType) {
          return '你' + (fromBottom ? '从底部摸到' : '摸到') + '「' + name(m.privateType) + '」';
        }
        return actor + (fromBottom ? '从底部摸了一张牌' : '摸了一张牌');
      }
      case 'defuse': {
        const fromBottom = m.rawText.includes('底部');
        return actor + (fromBottom ? '从底部摸到' : '摸到') + '炸弹，被迫消耗 1 张泻火！';
      }
      case 'out': {
        const fromBottom = m.rawText.includes('底部');
        return actor + (fromBottom ? '从底部摸到' : '摸到') + '炸弹，出局了！';
      }
      case 'insert':
        return actor + '已将炸弹藏回牌库';
      default: {
        // Fallback: replace engine default names with real names cleanly
        if (m.key === 'skip') return actor + '跳过一个回合';
        if (m.key === 'triple' && m.wanted) return tgt + '没有「' + name(m.wanted) + '」，落空！';
        if (m.target != null && m.rawText.includes('已没有手牌')) return tgt + '已没有手牌';
        return actor + '已行动';
      }
    }
  }

  return { handIds, captureEventMeta, formatEventForViewer };
}
module.exports = { createEvents };
