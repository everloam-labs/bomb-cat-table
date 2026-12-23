'use strict';
const rules = require('../core/engine.js');
const { label, STAMPS } = require('./table-view.js');
const { drawBombDepth } = require('./bomb-depth.js');
const { drawMenu } = require('./table-menu.js');
const { drawCardDetail } = require('./codex-modal.js');
const { rect: R, contains: inside } = require('../ui/layout.js');
function rank(s) {
  return s.winner === 0 ? 1 : s.dead.includes(0) ? s.n - s.dead.indexOf(0) : s.n;
}

function paintModal({
  ctx,
  view,
  name,
  bounds,
  ui,
  components,
  controls,
  services,
  adapter,
  media,
  input,
  zones,
  invalidate,
  table,
  deps,
  lobby,
}) {
  const { drawModal } = components;
  const { write, btn, buttonsIn, add, card, open } = controls;
  const { state: s } = view,
    safe = bounds.modalSafe ?? bounds.safe;
  if (name === 'guide' || name === 'emote') {
    if (!ui.content) {
      const common = { onClose: () => open(ui.origin), invalidate };
      if (name === 'guide')
        ui.content = (deps.guide ?? require('./guide-modal.js')).createGuideModal({
          ...common,
          onCodex: () => open('codex'),
        });
      else
        ui.content = (
          deps.emotePicker ?? require('../ui/components/emote-picker.js')
        ).createEmotePicker({
          onPick: (id) => {
            services.audio?.unlock?.();
            services.audio?.playSfx?.('tap');
            table.useEmote(id);
            open(null);
          },
          onClose: () => open(null),
        });
    }
    zones.pressedId = input.state.pressedId;
    ui.content.render(
      ctx,
      name === 'emote' ? R(0, 0, bounds.width, bounds.height) : safe,
      media,
      zones,
      bounds.table.actions.y - 4,
    );
    return;
  }
  const title = {
    menu: '牌桌菜单',
    peek: '你知道的牌顶',
    alter: '重排牌顶',
    defuse: '把炸弹藏回去',
    detail: rules.name(ui.content) ?? '牌面说明',
    room: '好友房 ' + (view.room?.code ?? ''),
    result: '本局结算',
  }[name];
  if (!title) return;
  const isForced = ['alter', 'defuse'].includes(name);
  const width = Math.min(safe.width - 20, 480);
  const sheetHeight =
    name === 'menu'
      ? 620
      : name === 'room'
        ? 266
        : name === 'detail'
          ? 600
          : name === 'peek' || name === 'alter'
            ? 363
            : 490;
  const { body, footer, close, backdrop, panel } = drawModal(ctx, safe, {
    title,
    closable: !isForced,
    width,
    height: Math.min(safe.height - 15, sheetHeight),
    footerHeight: name === 'menu' ? 62 : 58,
  });
  const closeIt = () => {
    if (!isForced) {
      open(name === 'detail' ? ui.origin : null);
    }
  };
  if (backdrop)
    add(backdrop, 'modal-background', (e) => {
      if (panel && !inside(panel, e.x, e.y)) closeIt();
    });
  if (panel) add(panel, 'modal-interior', () => {});
  if (close && !isForced) add(close, 'modal-close', closeIt);
  const footerRow = R(footer.x + 4, footer.y + 3, footer.width - 8, 44);
  if (name === 'menu') {
    drawMenu({
      ctx,
      body,
      footer,
      view,
      zones,
      services,
      invalidate,
      table,
      open,
      lobby,
      controls,
    });
  } else if (name === 'defuse') {
    drawBombDepth({ ctx, view, body, footer: footerRow, ui, controls, table, invalidate });
  } else if (name === 'peek' || name === 'alter') {
    const cards = name === 'peek' ? s.p[0].known : (s.pending?.top ?? []);
    const w = Math.min(86, (body.width - 21) / Math.max(1, cards.length)),
      h = w * 1.37;
    cards.forEach((c, i) => {
      const r = R(
          body.x + (body.width - (w + 7) * cards.length + 7) / 2 + i * (w + 7),
          body.y + 30,
          w,
          h,
        ),
        orderIndex = view.ordering.indexOf(c.id);
      card(r, c, { selected: orderIndex >= 0 });
      if (name === 'alter') add(r, 'order-' + c.id, () => table.order(c.id));
      write(
        ctx,
        orderIndex >= 0
          ? '新第 ' + (orderIndex + 1) + ' 张'
          : name === 'peek'
            ? '第 ' + (i + 1) + ' 张'
            : '点选顺序',
        R(r.x, r.y + h + 4, r.width, 18),
        { size: 11 },
      );
    });
    write(
      ctx,
      name === 'alter' ? '从先摸到后摸依次选牌，再确认。' : '顺序保持不变，只有你可见。',
      R(body.x, body.y + 4, body.width, 18),
      { size: 12 },
    );
    buttonsIn(
      footerRow,
      name === 'alter'
        ? [
            [
              'reorder',
              '确认牌序',
              () => {
                if (table.act('reorder', { order: view.ordering })) open(null);
              },
              {
                variant: 'primary',
                disabled: !cards.length || view.ordering.length !== cards.length,
              },
            ],
          ]
        : [['continue', '继续牌局', () => open(null), { variant: 'primary' }]],
    );
  } else if (name === 'detail') {
    drawCardDetail(ctx, body, media, ui.content, components.drawCard);
    buttonsIn(footerRow, [['close', ui.origin === 'discard' ? '返回弃牌堆' : '返回牌桌', closeIt]]);
  } else if (name === 'room') {
    write(ctx, '把房号分享给好友，邀请下一局。', R(body.x, body.y + 12, body.width, 30));
    write(ctx, '好友开黑可配合微信语音通话', R(body.x, body.y + 45, body.width, 30), { size: 12 });
    buttonsIn(footerRow, [
      [
        'copy',
        '复制房号',
        () => {
          (adapter.copyText ?? adapter.copyToClipboard ?? adapter.setClipboardData)?.(
            view.room.code,
          );
          open(null);
        },
      ],
      [
        'share',
        '微信转发',
        () =>
          adapter.shareRoom?.(
            view.room.code,
            view.room.roster?.find((p) => p.isMe)?.name ?? '玩家',
          ),
        { variant: 'primary' },
      ],
    ]);
  } else if (name === 'result') {
    const winner = label(s, s.winner),
      awards = (s.stamps ?? []).map((x) => STAMPS[x]).filter(Boolean);
    write(ctx, winner + '获胜 · 你第 ' + rank(s) + ' 名', R(body.x, body.y + 9, body.width, 43), {
      size: 21,
    });
    write(ctx, s.n + ' 人局 · ' + s.turn + ' 回合', R(body.x, body.y + 56, body.width, 24));
    write(
      ctx,
      '今夜集章 · ' + (awards.join(' / ') || '暂无') + ' · ' + awards.length + '/4',
      R(body.x, body.y + 86, body.width, 30),
      { size: 13 },
    );
    btn(
      R(body.x + 6, body.y + 127, body.width - 12, 46),
      'recap',
      '偷看 AI 心路复盘',
      () => open('recap'),
      {
        variant: 'primary',
      },
    );
    btn(R(body.x + 6, body.y + 179, body.width - 12, 44), 'history', '查看本局牌谱', () =>
      open('history'),
    );
    const choices =
      view.mode === 'solo'
        ? [
            ['back', '返回大厅', () => lobby(view)],
            [
              'again',
              '再来一局',
              () => {
                open(null);
                table.finalAction('again');
              },
              { variant: 'primary' },
            ],
          ]
        : view.room?.isHost
          ? [
              ['room', '返回房间', () => table.finalAction('lobby')],
              [
                'again',
                '再来一局',
                () => {
                  open(null);
                  table.finalAction('again');
                },
                { variant: 'primary' },
              ],
            ]
          : [['wait', '等待房主', () => {}, { disabled: true }]];
    buttonsIn(footerRow, choices);
  }
}
module.exports = { paintModal };
