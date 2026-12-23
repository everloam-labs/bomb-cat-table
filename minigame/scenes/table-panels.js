'use strict';
const rules = require('../core/engine.js');
const { label, STAMPS } = require('./table-view.js');
const { drawBombDepth } = require('./bomb-depth.js');
const { drawMenu } = require('./table-menu.js');
const { drawCardDetail } = require('./codex-modal.js');
const { rect: R, centered } = require('../ui/layout.js');
const { drawBoardFrame } = require('../ui/components/board-frame.js');
const { drawTopCards } = require('./table-top.js');
function rank(s) {
  return s.winner === 0 ? 1 : s.dead.includes(0) ? s.n - s.dead.indexOf(0) : s.n;
}

function paintTablePage({
  ctx,
  at,
  pile,
  view,
  name,
  bounds,
  host,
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
  const { write, btn, buttonsIn, open } = controls;
  const { state: s } = view;
  if (name === 'guide' || name === 'emote') {
    if (!ui.content) {
      const common = { onClose: () => open(ui.origin), invalidate };
      if (name === 'guide')
        ui.content = (deps.guide ?? require('./guide-modal.js')).createGuideModal({
          ...common,
          returnLabel: ui.origin ? '返回菜单' : '返回牌桌',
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
    if (name === 'emote') {
      const { body, footer } = drawBoardFrame(ctx, host, { title: '快捷表情', zones });
      ui.content.render(ctx, body, media, zones, R(0, 0, bounds.width, bounds.height));
      btn(
        centered(footer, Math.min(198, footer.width), 46),
        'close-faces',
        '收起表情',
        () => open(null),
        { round: true },
      );
    } else ui.content.render(ctx, host, media, zones);
    return;
  }
  const title = {
    menu: '牌桌菜单',
    peek: '已知牌顶',
    alter: '重排牌顶',
    defuse: '泻火成功 · 藏回炸弹',
    detail: rules.name(ui.content) ?? '牌面说明',
    room: '好友房 ' + (view.room?.code ?? ''),
    result: '本局结算',
  }[name];
  if (!title) return;
  const forced = name === 'alter' || name === 'defuse';
  const closeIt = () => open(name === 'detail' ? ui.origin : null);
  const { body, footer } = drawBoardFrame(ctx, host, {
    title,
    zones,
    onClose: forced ? undefined : closeIt,
    plain: name === 'menu',
  });
  const footerRow = centered(footer, footer.width - 8, 46);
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
    drawBombDepth({ ctx, at, input, view, body, footer: footerRow, ui, controls, table, invalidate });
  } else if (name === 'peek' || name === 'alter') {
    drawTopCards({
      ctx,
      at,
      pile,
      input,
      view,
      body,
      footer: footerRow,
      controls,
      table,
      ui,
      invalidate,
      reorder: name === 'alter',
    });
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
    body.y += Math.max(0, (body.height - 254) * 0.4);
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
module.exports = { paintTablePage };
