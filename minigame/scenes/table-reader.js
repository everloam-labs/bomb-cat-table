'use strict';
const { box, imageContain, theme } = require('../ui/theme.js');
const { orderedHand } = require('./table-hand.js');
const { giftAction } = require('./table-actions.js');
const { createCardRows } = require('../ui/card-rows.js');
const { rect: R, bottom } = require('../ui/layout.js');
const { drawBoardFrame } = require('../ui/components/board-frame.js');
const rules = require('../core/engine.js');
const wantedTypes = rules.keys.filter((t) => t !== 'bomb');

function historyLines(table, recap) {
  const trace = recap ? table.aiTrace() : [];
  const phases = { turn: '出牌', defuse: '藏雷', reaction: '拦截', emote_reply: '接话' };
  if (trace.length)
    return trace.flatMap((step, i) => [
      i +
        1 +
        ' · ' +
        step.seatName +
        (step.personaTitle ? ' · ' + step.personaTitle : '') +
        '（' +
        (phases[step.phase] || '行动') +
        ' · ' +
        step.ms +
        'ms）',
      '🧠 盘算：' + (step.thought || '没留下盘算'),
      '🃏 决策：' + (step.decision || '无'),
      ...(step.quip ? ['💬 嘴炮：' + step.quip] : []),
    ]);
  const entries = recap ? table.recap() : table.history();
  if (!entries.length) return [recap ? '本局暂无可复盘的电脑行动。' : '本局还没有出牌记录。'];
  return entries.map(
    (e) =>
      '第 ' +
      e.turn +
      ' 回合 · ' +
      e.seat +
      ' · ' +
      e.action +
      (e.cards?.length ? ' · ' + e.cards.join('、') : '') +
      (e.effect ? ' · ' + e.effect : ''),
  );
}

// Prepare the stationary controls once when a table or selection changes.
// The scrolling part keeps the newest hit zones even on a cached frame.
function tableReader(name, { view, table, controls, components, ui, adapter, invalidate, five }) {
  const { state: s } = view;
  const { add, open, attempt, buttonsIn, show, write } = controls;
  const forced = name === 'reclaim';
  const wanted = name === 'wanted';
  const recap = name === 'recap';
  const title = {
    discard: '公开弃牌 · ' + s.discard.length + ' 张',
    reclaim: '从弃牌堆取回一张',
    hand: '我的手牌 · ' + s.p[0].h.length + ' 张',
    wanted: '点名要一张牌',
    history: '本局牌谱',
    recap: '偷看 AI 心路复盘',
  }[name];
  if (!title) return null;
  const cards =
    name === 'discard'
      ? s.discard
      : forced
        ? table.reclaimOptions()
        : name === 'hand'
          ? orderedHand(s)
          : null;
  function closeIt() {
    if (wanted) table.clearChoice();
    open(null);
  }
  const picked =
    forced && ui.pick?.serial === s.serial ? cards.find((c) => c.id === ui.pick.id) : undefined;
  function fixed(ctx, safe, media, zones) {
    const { body, footer } = drawBoardFrame(ctx, safe, {
      title,
      zones,
      onClose: forced ? undefined : closeIt,
    });
    // If a small adjustment fits the last row, avoid making the player
    // scroll for a sliver of card. Keep longer hands at their readable size.
    const width = Math.min(128, (body.width - 27) / 3);
    const natural = Math.round(width / 0.69) + 16;
    const fit = cards?.length ? Math.floor(body.height / Math.ceil(cards.length / 3)) : natural;
    const pitch = cards
      ? fit >= Math.max(118, natural * 0.84)
        ? Math.min(natural, fit)
        : natural
      : wanted
        ? 51
        : 29;
    const cardWidth = pitch < natural ? Math.min(width, (pitch - 16) * 0.69) : width;
    const row = R(footer.x + 4, footer.y + 3, footer.width - 8, 46);
    if (name === 'discard') buttonsIn(row, [['close', '返回牌桌', closeIt, { variant: 'mint' }]]);
    else if (name === 'hand' && view.canAct && s.phase === 'favor')
      buttonsIn(row, [['continue', '回牌桌', closeIt], giftAction(view, table, closeIt)]);
    else if (name === 'hand')
      buttonsIn(row, [
        ['continue', '回牌桌', closeIt],
        [
          'play',
          '出牌',
          () => {
            open(null);
            attempt();
          },
          { disabled: !table.selectionKey(), variant: 'primary' },
        ],
      ]);
    else if (wanted)
      buttonsIn(row, [
        ['back', '返回选人', () => open('target')],
        [
          'confirm',
          '确认出牌',
          () => {
            if (table.playSelection()) open(null);
          },
          { variant: 'primary', disabled: view.requested === null },
        ],
      ]);
    else if (forced) {
      buttonsIn(row, [
        [
          'reclaim',
          picked ? '确认取回 · ' + rules.name(picked.type) : '选一张弃牌取回',
          () => {
            if (picked && table.act('reclaim', { discardId: picked.id })) open(null);
          },
          { disabled: !picked, variant: 'mint', round: true },
        ],
      ]);
    } else
      buttonsIn(row, [
        ['close', recap ? '返回结算' : '返回牌桌', () => open(recap ? 'result' : null)],
      ]);
    const lines = cards || wanted ? null : historyLines(table, recap);
    return { body, cardWidth, pitch, lines };
  }

  function pick(c) {
    if (name === 'discard') show(c.type);
    else if (forced) {
      ui.pick = picked?.id === c.id ? null : { id: c.id, serial: s.serial };
      invalidate();
    } else table.toggle(c.id, { five });
  }

  function drawGrid(ctx, { body, cardWidth, pitch, lines }, media) {
    const columns = cards ? 3 : wanted ? (body.width > 316 ? 3 : 2) : 1;
    const count = (cards ?? lines ?? wantedTypes).length;
    const max = Math.max(0, Math.ceil(count / columns) * pitch - body.height);
    ui.scroll = Math.min(ui.scroll, max);
    if (max > 0) {
      const length = Math.max(24, body.height ** 2 / (body.height + max));
      const y = body.y + ((body.height - length) * ui.scroll) / max;
      box(ctx, R(body.x + body.width + 3, y, 3, length), 'rgba(255,222,150,0.65)', null, 1.5);
    }
    const scroll = {
      kind: 'scroll',
      axis: 'y',
      scrollOffset: () => ui.scroll,
      scrollMax: () => max,
      onScroll: (v) => {
        ui.scroll = v;
        invalidate();
      },
    };
    const scrollParent = cards ? 'cards-scroll' : 'modal-scroll';
    add(body, scrollParent, () => {}, scroll);
    if (cards) {
      if (!ui.rows) ui.rows = createCardRows(adapter);
      const at = (i) => cards[name === 'discard' ? cards.length - 1 - i : i];
      ui.rows.paint(ctx, {
        area: body,
        scroll: ui.scroll,
        pitch,
        count,
        media,
        item(i) {
          const c = at(i);
          return {
            type: c.type,
            selected: forced ? picked?.id === c.id : view.selected.includes(c.id),
            width: cardWidth,
            height: pitch - 16,
            x: body.width / 6 - cardWidth / 2 + (i % 3) * (body.width / 3),
            y: 12,
          };
        },
        render(target, { type, image, selected, width, height }, x, y) {
          components.drawCard(target, R(x, y, width, height), { type, image, selected });
        },
        hit(i, rect) {
          const c = at(i);
          add(rect, 'modal-card-' + c.id, () => pick(c), { ...scroll, scrollParent });
        },
      });
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(body.x, body.y, body.width, body.height);
    ctx.clip();
    const end = Math.min(count, Math.ceil((ui.scroll + body.height) / pitch) * columns);
    for (let i = Math.floor(ui.scroll / pitch) * columns; i < end; i++) {
      const y = body.y + Math.floor(i / columns) * pitch - ui.scroll;
      if (lines) {
        const line = lines[i];
        write(ctx, line, R(body.x + 6, y, body.width - 12, pitch), {
          align: 'left',
          size: 13,
          color: /否决|泻火|触雷/.test(line) ? '#ffc279' : '#f6e2af',
        });
        continue;
      }
      const width = (body.width - (columns - 1) * 6) / columns;
      const type = wantedTypes[i];
      const r = R(body.x + (i % columns) * (width + 6), y, width, pitch - 5);
      const top = Math.max(y, body.y),
        endY = Math.min(bottom(r), bottom(body));
      if (endY <= top) continue;
      const selected = view.requested === type;
      components.drawButton(ctx, r, { label: '', selected, variant: 'jade' });
      const art = R(r.x + 6, y + 9, 24, 24);
      box(ctx, art, theme.cream, null, 6);
      imageContain(ctx, media.imageFor('cards', rules.C[type].art), art);
      write(ctx, rules.name(type), R(r.x + 32, y, r.width - 37, 41), {
        size: 13,
        color: selected ? theme.ink : theme.cream,
      });
      add(R(r.x, top, width, endY - top), 'modal-item-' + i, () => table.pickWanted(type), {
        ...scroll,
        scrollParent,
      });
    }
    ctx.restore();
  }
  function render(ctx, safe, media, zones) {
    drawGrid(ctx, fixed(ctx, safe, media, zones), media);
  }
  function frameKey(pressed) {
    const fixed = [
      'give',
      'modal-close',
      'back',
      'close',
      'play',
      'continue',
      'confirm',
      'reclaim',
    ];
    return (picked?.id ?? '') + ':' + (fixed.includes(pressed) ? pressed : '');
  }
  return { fixed, drawGrid, render, frameKey, cards };
}
module.exports = { tableReader };
