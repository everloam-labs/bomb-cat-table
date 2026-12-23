'use strict';
const rules = require('../core/engine.js');
const { theme, box, text } = require('../ui/theme.js');
const { icon } = require('../ui/components/icon.js');
const { rect: R, centered } = require('../ui/layout.js');
const { label } = require('./table-view.js');
const { unplayable } = require('./table-hand.js');
const { drawPairActions } = require('./pair-actions.js');

// Drawing a symbol inside the label can trigger a cold font fallback on
// the final frame of the deal. Keep the direction and the name centered.
function drawNextSeat(ctx, status, direction, name) {
  const title = '下一位 ' + name;
  const y = status.y + 27.5;
  const size = 12;
  const gap = 4;
  ctx.save();
  ctx.font = '700 ' + size + 'px ' + theme.font;
  const width = Math.min(status.width - size - gap, ctx.measureText?.(title)?.width ?? title.length * size);
  const left = status.x + (status.width - width - size - gap) / 2;
  icon(ctx, direction === -1 ? 'counterclockwise' : 'clockwise', left + size / 2, y, size, theme.cream);
  text(ctx, title, left + size + gap, y, {
    size, weight: 700, align: 'left', color: theme.cream, maxWidth: width,
  });
  ctx.restore();
}

// A gift is private until the player confirms the selected card, in either hand layout.
function giftAction(view, table, committed) {
  const { state, selected } = view;
  const card = state.p[0].h.find((c) => c.id === selected[0]);
  const who = label(state, state.pending.source);
  return [
    'give',
    card ? '交给' + who : '选择一张手牌',
    () => {
      if (card && table.act('give', { cardId: card.id })) committed?.();
    },
    { variant: 'mint', disabled: !card || !view.canAct, round: true },
  ];
}

function playhead(view, s) {
  if (!view.viewReady) return '逐席发牌中';
  if (view.locked) return '正在同步你的操作…';
  if (!s.p[0].alive && s.phase !== 'end') return '你已出局 · 观战中（可随时退出）';
  if (
    view.mode === 'online' &&
    !view.canAct &&
    /reconnect|offline|disconnect|error/i.test(view.status)
  )
    return '连接中，等待房间同步';
  if (s.phase === 'end') return label(s, s.winner) + '获胜';
  if (s.phase === 'favor')
    return label(s, s.pending.target) + '选一张牌给' + label(s, s.pending.source);
  if (s.phase === 'reaction')
    return view.canAct ? '是否否决「' + s.pending.title + '」？' : '等待行动生效';
  if (s.phase === 'defuse')
    return view.canAct ? '泻火成功，选择藏雷位置' : label(s, s.actor) + '正在藏雷';
  if (s.phase === 'alter')
    return view.canAct ? '重排牌顶后继续出牌' : label(s, s.actor) + '正在重排牌顶';
  if (s.phase === 'reclaim')
    return view.canAct ? '从弃牌堆取回一张' : label(s, s.actor) + '正在挑选弃牌';
  return label(s, s.actor) + '行动' + (s.due > 1 ? ' · 尚有 ' + s.due + ' 回合' : '');
}

function drawActions({
  ctx,
  view,
  plane,
  fan,
  table,
  services,
  components,
  controls,
  media,
  five,
  invalidate,
  handRow,
  lobby,
  setFive,
}) {
  const { state: s } = view;
  const { actions: action } = plane;
  const { write, add, btn, buttonsIn, open, attempt } = controls;
  const { drawAvatar } = components;
  const selected = table.selectionKey(five),
    can = view.canAct;
  if (!s.p[0].alive && s.phase !== 'end') {
    const watching = fan
      ? label(s, fan.source) +
        ' 抽 ' +
        label(s, fan.target) +
        ' 的牌' +
        (fan.slot === null ? '' : ' · 第 ' + (fan.slot + 1) + ' 张')
      : playhead(view, s);
    write(ctx, view.notice || watching, R(action.x, action.y, action.width, 24), { size: 15 });
    const solo = view.mode === 'solo';
    const exits = [['spectator-home', solo ? '返回大厅' : '离开房间', () => lobby(view)]];
    if (solo)
      exits.push([
        'spectator-again',
        '再来一局',
        () => table.finalAction('again'),
        { variant: 'primary' },
      ]);
    buttonsIn(
      centered(
        R(action.x, action.y + 34, action.width, 50),
        Math.min(action.width, solo ? 310 : 190),
        50,
      ),
      exits,
    );
    return;
  }
  const message =
    can && s.phase === 'turn' && s.due === 1
      ? s.turn === 1
        ? '你先手'
        : '你的回合'
      : playhead(view, s);
  if (!fan) {
    const next = view.viewReady && s.phase !== 'end' ? table.nextSeat() : undefined;
    const w = Math.max(110, action.width - 186);
    const status = centered(R(action.x, action.y, action.width, 36), w, 36);
    write(
      ctx,
      message,
      { ...status, height: next === undefined ? 34 : 19 },
      { size: 16, color: theme.gold, weight: 900 },
    );
    if (next !== undefined) drawNextSeat(ctx, status, s.dir, label(s, next));
  }
  const face = R(action.x + 32, action.y - 4, 44, 44);
  drawAvatar(ctx, R(action.x, action.y + 2, 31, 31), {
    image: media.imageFor('avatars', s.p[0].avatar ?? 0),
    active: can,
  });
  icon(ctx, 'wink', face.x + 22, face.y + 22, 27, '#ffda68');
  if (s.p[0].alive) add(face, 'faces', () => open('emote'));
  if (!fan && action.width > 324) {
    const r = R(face.x + 44, face.y, 44, 44),
      audio = services.audio;
    const muted = audio?.muted || !audio?.getAudioState?.()?.bgm?.enabled;
    icon(ctx, muted ? 'muted' : 'music', r.x + 18, r.y + 22, 19, theme.cream);
    add(r, 'music', () => {
      if (audio?.muted) audio.setMuted(false);
      else audio?.toggleTrack?.('bgm');
      invalidate();
    });
  }
  if (!fan && s.p[0].h.length) {
    const badge = R(action.x - 5, face.y + 27, 19, 15);
    box(ctx, badge, theme.ink, theme.gold, 8, 1);
    write(ctx, s.p[0].h.length, badge, { size: 11, color: theme.gold });
    add(R(action.x - 6, face.y, 38, 44), 'expand', () => open('hand'));
  }
  if (fan) {
    drawPairActions({ ctx, view, fan, action, write, btn, table });
    return handRow(view, fan);
  }
  const bar = centered(
    R(action.x, action.y + 41, action.width, 48),
    Math.min(200, action.width - 150),
    48,
  );
  if (s.phase === 'reaction' && can) {
    const suffix =
      view.mode === 'online' ? ' ' + Math.ceil(table.reactionLeft() / 1000) + '秒' : '';
    buttonsIn(bar, [
      ['pass', '放过' + suffix, () => table.act('react', { stop: false })],
      ['nope', '否决', () => table.act('react', { stop: true }), { variant: 'primary' }],
    ]);
  } else if (s.phase === 'favor' && can) {
    buttonsIn(bar, [giftAction(view, table)]);
    const card = s.p[0].h.find((c) => c.id === view.selected[0]);
    write(
      ctx,
      view.notice || (card ? '将交出「' + rules.name(card.type) + '」' : '点牌后确认，或拖到对方头像交牌'),
      R(action.x, bar.y + bar.height + 5, action.width, 17),
      { size: 12 },
    );
    return handRow(view);
  } else if (s.phase === 'turn' && can) {
    if (five || (s.fiveEnabled !== false && new Set(s.p[0].h.map((c) => c.type)).size >= 5))
      btn(
        R(action.x + action.width - 68, bar.y, 68, 44),
        'five',
        five ? '退出' : '凑五种',
        () => setFive(!five),
        { selected: five, fontSize: 12, round: true },
      );
    if (view.selected.length || five) {
      if (!selected) {
        write(ctx, five ? '已选 ' + view.selected.length + ' / 5' : '再点取消 · 长按看牌', bar, { size: 14 });
      } else if (rules.needsTarget(selected)) {
        write(ctx, '点亮起的对手头像', bar, { size: 14, color: theme.gold });
        add(bar, 'play', () => attempt());
      } else btn(bar, 'play', '出牌', () => attempt(), { variant: 'primary', round: true });
      if (view.selected.length) btn(R(action.x, bar.y, 65, 44), 'cancel', '取消', () => table.clearChoice(), { round: true });
    } else write(ctx, '点牌堆或向下拖动摸牌', bar, { size: 14, color: theme.cream });
  } else if (s.phase === 'end')
    buttonsIn(bar, [['result', '结算', () => open('result'), { variant: 'primary' }]]);
  else {
    const event = s.pending;
    const caption =
      s.phase === 'reaction' && event?.key
        ? label(s, event.source) +
          (event.target == null ? '' : ' → ' + label(s, event.target)) +
          ' · ' +
          rules.name(event.key)
        : s.phase === 'turn'
          ? '对手思考中…'
          : '';
    write(ctx, caption, bar, { size: 14 });
  }
  const subHint = view.selected.length
    ? selected
      ? rules.name(selected) +
        ' · ' +
        (rules.C[selected]?.hint ?? rules.combos[selected]?.hint ?? '')
      : unplayable(
          view,
          s.p[0].h.filter((c) => view.selected.includes(c.id)),
          table,
          five,
        )
    : five ? '依次点选五种不同的牌' : view.viewReady && can && s.phase === 'turn'
      ? '点牌选中  ·  上滑直接出  ·  点头像看手牌'
      : '';
  const hintLine = R(action.x, bar.y + bar.height + 5, action.width, 17);
  if (view.notice) components.drawToast(ctx, hintLine, { message: view.notice, inline: true });
  else if (action.height >= 62 && subHint)
    write(ctx, subHint, hintLine, {
      size: 12,
      color: '#f6e6cb',
    });
  handRow(view);
}

module.exports = { drawActions, giftAction };
