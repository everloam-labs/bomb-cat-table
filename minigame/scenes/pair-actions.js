'use strict';

const rules = require('../core/engine.js');
const { rect } = require('../ui/layout.js');
const { theme } = require('../ui/theme.js');
const { label } = require('./table-view.js');

function drawPairActions({ ctx, view, fan, action, write, btn, select, table }) {
  const { state: s, locked, canAct, picking } = view;
  const { source, target, slot, count } = fan;
  const { x, y, width } = action;
  const center = x + width / 2;
  const title =
    source === 0
      ? '抽取' + label(s, target) + '的手牌'
      : target === 0
        ? label(s, source) + '在抽你的牌'
        : label(s, source) + ' 抽 ' + label(s, target) + ' 的牌';
  write(ctx, title, rect(x + 75, y, width - 150, 23), { size: 15, color: theme.gold });
  const passive = (message) => write(ctx, message, rect(x + 4, y + 34, width - 8, 46), { size: 14 });
  if (fan.take !== undefined) return passive(s.event.text);
  if (!canAct) {
    if (locked) return passive('正在抽走…');
    if (/reconnect|offline|disconnect|error/i.test(view.status)) return passive('连接中，等待房间同步');
    const card = target === 0 && s.p[0].h.find((c) => c.id === s.pending.selectedId);
    return passive(
      card
        ? '对方选中了你的「' + rules.name(card.type) + '」'
        : slot === null
          ? '正在选牌…'
          : '已选中第 ' + (slot + 1) + ' 张，等待确认',
    );
  }
  const w = Math.min(174, width - 122);
  const step = (delta) => select(((slot ?? (delta > 0 ? -1 : 0)) + delta + count) % count);
  if (count > 1) {
    btn(rect(center - w / 2 - 59, y + 31, 50, 49), 'pair-prev', '‹', () => step(-1), {
      round: true,
      fontSize: 26,
    });
    btn(rect(center + w / 2 + 9, y + 31, 50, 49), 'pair-next', '›', () => step(1), {
      round: true,
      fontSize: 26,
    });
  }
  btn(rect(center - w / 2, y + 31, w, 49), 'pair-confirm', '确认抽走', () => table.act('steal', { slot }), {
    variant: 'primary',
    round: true,
    fontSize: 16,
    disabled: slot === null || picking !== null || slot !== s.pending.slot,
  });
  const hint =
    slot === null
      ? count === 1
        ? '点选最后一张牌'
        : '点选牌背或左右滑动，确认后抽走'
      : '已选第 ' + (slot + 1) + ' / ' + count + ' 张' + (count > 1 ? ' · 确认前可以换选' : '');
  write(ctx, hint, rect(x, y + 84, width, 18), { size: 12, color: '#e5d9cb' });
}

module.exports = { drawPairActions };
