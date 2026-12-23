'use strict';

const { box, theme } = require('../ui/theme.js');
const { icon } = require('../ui/components/icon.js');
const { rect, bottom } = require('../ui/layout.js');
const { drawAudioRows } = require('./audio-modal.js');
const { SPEEDS } = require('./table-controller.js');

function drawMenu({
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
}) {
  const { btn, buttonsIn, write } = controls;
  const { state, prefs } = view;
  const solo = view.mode === 'solo';
  const x = body.x + 6,
    width = body.width - 12;
  const row = (y, h) => rect(x, y, width, h);
  // Reserve full touch targets for short phones. Spend extra height on section spacing.
  const compact = body.height < 430;
  const gap = compact ? 4 : 9;
  const h = Math.min(58, Math.max(44, (body.height - 38 - 8 * gap) / (solo ? 7 : 6)));
  const col = (i, j) =>
    rect(x + (j * (width + gap)) / 2, body.y + gap + i * (h + gap), (width - gap) / 2, h);
  const items = [
    ['codex', '卡牌图鉴', 'cards'],
    ['guide', '玩法规则', 'book'],
    ['history', '查看牌谱', 'history'],
  ];
  items.forEach(([name, label, symbol], i) => {
    const r = col(Math.floor(i / 2), i % 2);
    btn(r, 'modal-item-' + i, '    ' + label, () => open(name), { fontSize: 14 });
    icon(ctx, symbol, r.x + r.width / 2 - 36, r.y + h / 2 - 2, 17, theme.gold);
  });
  btn(
    col(1, 1),
    'motion',
    prefs.reduced ? '恢复动效' : '减弱动效',
    () => table.applyPrefs({ reduced: !prefs.reduced }),
    { fontSize: 14, variant: prefs.reduced ? 'jade' : 'secondary' },
  );
  const mode = row(col(2, 0).y, h);
  let y = bottom(mode) + gap;
  if (solo) {
    btn(mode, 'ai', 'AI 对话', () => table.applyPrefs({ ai: !prefs.ai }), {
      variant: 'toggle',
      selected: prefs.ai,
      fontSize: 14,
    });
    if (!compact) {
      write(ctx, '电脑出牌速度', row(y, 24), { align: 'left', size: 14, color: theme.gold });
      y += 27;
    }
    buttonsIn(
      row(y, h),
      SPEEDS.map((speed) => [
        'speed-' + speed,
        speed + '×' + (speed === 0.5 ? ' 慢速' : ''),
        () => table.applyPrefs({ speed }),
        { selected: prefs.speed === speed, fontSize: 13 },
      ]),
    );
    y += h + gap;
  } else {
    btn(mode, 'room-info', '好友房  ·  ' + view.room?.code, () => open('room'), {
      variant: 'jade',
    });
  }
  const room = bottom(body) - y;
  const showStatus = room >= 164;
  const audioHeight = Math.min(190, room - (showStatus ? 32 : 0));
  const tracks = row(y + (room - audioHeight - (showStatus ? 32 : 0)) / 2, audioHeight);
  box(
    ctx,
    rect(tracks.x - 3, tracks.y, tracks.width + 6, tracks.height),
    'rgba(6,30,22,.46)',
    'rgba(197,172,107,.24)',
    13,
    1,
  );
  drawAudioRows(
    ctx,
    rect(tracks.x + 8, tracks.y, tracks.width - 16, tracks.height),
    zones,
    services.audio,
    invalidate,
  );
  if (showStatus)
    write(
      ctx,
      solo ? '单机  ·  ' + state.n + ' 人局，打开菜单时暂停' : '好友房  ·  打开菜单时牌局继续',
      row(bottom(body) - 32, 30),
      { size: 12, color: '#c2ddcb' },
    );
  const actions = [['home', solo ? '返回主页' : '离开房间', () => lobby(view)]];
  if (solo) actions.push(['seats', '换人数', () => lobby(view, true)]);
  actions.push(['continue', '继续牌局', () => open(null), { variant: 'mint' }]);
  buttonsIn(row(footer.y + 4, 48), actions, { gap: 7 });
}
module.exports = { drawMenu };
