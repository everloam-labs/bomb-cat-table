'use strict';

const engine = require('../core/engine.js');
const { theme, box, gradient, imageCover, clearShadow } = require('../ui/theme.js');
const { inset, bottom } = require('../ui/layout.js');
const { drawAvatar, drawName } = require('../ui/components/avatar.js');
const { icon } = require('../ui/components/icon.js');
const { R, text, rectButton, distributed } = require('./codex-modal.js');

function wood(ctx, area) {
  ctx.save();
  ctx.shadowColor = 'rgba(12,5,2,.72)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  box(ctx, { ...area, y: area.y + 4 }, '#613019', '#160d09', 22);
  clearShadow(ctx);
  box(
    ctx,
    area,
    gradient(ctx, area.y, area.height, '#a46338', '#6a3c24', '#80401c'),
    '#e0a250',
    22,
    1.4,
  );
  box(ctx, inset(area, 3), '#2a160f', '#3a2013', 20, 1);
  box(
    ctx,
    inset(area, 5),
    gradient(ctx, area.y, area.height, '#44291f', '#301d17', '#201511'),
    'rgba(252,197,115,.36)',
    17,
    1,
  );
  ctx.restore();
}

function createLobbyPanel({ state, services, actions, maxSeats, paintTitle }) {
  const { assets, audio } = services;
  function tap(action) {
    return () => {
      audio?.unlock?.();
      audio?.playSfx?.('tap');
      return action();
    };
  }

  function roster(ctx, region, members, online) {
    const step = Math.min(online ? 80 : 76, region.width / Math.max(1, members.length));
    const start = region.x + (region.width - step * members.length) / 2;
    members.forEach((m, i) => {
      const x = start + i * step;
      const stacked = online || step < 56;
      const side = stacked
        ? Math.min(region.height - 15, step - 6)
        : Math.min(region.height - 7, 26);
      const y = region.y + (region.height - side - (stacked ? 15 : 0)) / 2;
      const self = online ? m.isHost : i === 0;
      if (!stacked)
        box(
          ctx,
          R(x + 2, y - 3, step - 4, side + 6),
          '#22140f',
          self ? '#d8a454' : '#553728',
          17,
          1,
        );
      drawAvatar(ctx, R(x + (stacked ? (step - side) / 2 : 6), y, side, side), {
        image: assets?.imageFor('avatars', m.avatar),
        round: !online,
        active: online && self,
      });
      drawName(
        ctx,
        m.name,
        x + (stacked ? step / 2 : (step + side) / 2 + 1),
        y + (stacked ? side + 9 : side / 2),
        {
          color: self ? theme.gold : theme.cream,
          size: 12,
          maxWidth: step - (stacked ? 3 : side + 14),
        },
      );
    });
  }

  function solo(ctx, p, zones) {
    const { seats, configOpen } = state;
    const tiny = p.height < 200;
    const mid = p.x + p.width / 2;
    const ctaH = tiny ? 47 : 54,
      start = bottom(p) - ctaH;
    const top = R(p.x, p.y, p.width, 44);
    const adjust = R(p.x + 50, p.y, p.width - 100, 44);
    const shift = (d) => tap(() => actions.setSeats(seats + d));
    rectButton(ctx, zones, 'solo-minus', { ...top, width: 44 }, '−', shift(-1), {
      disabled: seats <= 2,
      fontSize: 23,
      round: true,
    });
    rectButton(
      ctx,
      zones,
      'solo-plus',
      { ...top, x: p.x + p.width - 44, width: 44 },
      '+',
      shift(1),
      { disabled: seats >= maxSeats, fontSize: 23, round: true },
    );
    box(ctx, inset(adjust, 0, 3), '#21130f', '#70472f', 19, 1);
    text(ctx, seats + ' 人局', mid - 24, top.y + 22, {
      size: 18,
      weight: 900,
      align: 'center',
      fill: theme.cream,
    });
    text(ctx, configOpen ? '收起 ▴' : '调整 ▾', mid + 32, top.y + 23, {
      size: 12,
      align: 'center',
      fill: theme.gold,
    });
    zones.push({ id: 'solo-config', rect: adjust, onTap: tap(actions.toggleConfig) });

    const row = R(p.x, p.y + 46, p.width, 44);
    if (configOpen) {
      const gap = Math.min(5, Math.max(1, (p.width - (maxSeats - 1) * 44) / (maxSeats - 2)));
      for (let n = 2; n <= maxSeats; n++) {
        const seat = distributed(row, n - 2, maxSeats - 1, gap);
        rectButton(
          ctx,
          zones,
          'seats-' + n,
          seat,
          n + ' 人',
          tap(() => actions.setSeats(n)),
          { radius: 10, fontSize: 13, selected: seats === n },
        );
      }
    } else {
      roster(ctx, row, actions.soloRoster(), false);
    }

    const y = (bottom(row) + start) / 2;
    const aiW = Math.min(126, p.width * 0.39);
    const cx = p.x + (p.width - aiW) / 2;
    text(
      ctx,
      '每席 ' + engine.startingHandSize + ' 张  ·  炸弹 ' + engine.count('bomb', seats) + ' 张',
      cx,
      y - 10,
      { align: 'center', size: 13, fill: theme.cream },
    );
    text(ctx, '点选出牌  ·  上滑甩牌', cx, y + 9, { align: 'center', size: 12, fill: '#d5bd99' });
    rectButton(
      ctx,
      zones,
      'solo-ai',
      R(p.x + p.width - aiW, y - 22, aiW, 44),
      state.available ? 'AI 大脑' : '普通电脑',
      tap(actions.toggleAI),
      {
        variant: 'toggle',
        selected: actions.soloAIEnabled(),
        disabled: !state.available,
        fontSize: 13,
      },
    );
    const restore = actions.savedGame(),
      w = restore ? p.width * 0.6 : p.width;
    rectButton(
      ctx,
      zones,
      'start-solo',
      R(p.x, start, w, ctaH),
      restore ? '开新局' : '开始 ' + seats + ' 人局',
      tap(actions.startSolo),
      { variant: 'primary', fontSize: tiny ? 18 : 21, radius: 17 },
    );
    if (restore)
      rectButton(
        ctx,
        zones,
        'resume-solo',
        R(p.x + w + 6, start, p.width - w - 6, ctaH),
        '继续上局',
        tap(actions.resumeGame),
        { variant: 'mint' },
      );
  }

  function join(ctx, p, zones) {
    const y = p.y + (p.height - 180) / 2;
    const top = R(p.x, y, p.width, 44);
    const next = R(p.x, y + 57, p.width, 56);
    const last = R(p.x, y + 126, p.width, 52);
    const disabled = state.busy;
    rectButton(
      ctx,
      zones,
      'nickname',
      top,
      '昵称  ·  ' + state.nickname + '  ›',
      () => actions.keys('name'),
      { variant: 'jade', disabled, round: true },
    );
    rectButton(
      ctx,
      zones,
      'create-room',
      next,
      disabled ? '连接中…' : '创建好友房',
      actions.createRoom,
      { variant: 'primary', disabled, fontSize: 19 },
    );
    if (!state.joinOpen) {
      rectButton(ctx, zones, 'join-toggle', last, '输入房号加入', tap(actions.showJoin), {
        disabled,
      });
      return;
    }
    rectButton(
      ctx,
      zones,
      'room-code',
      distributed(last, 0, 2),
      state.code || '输入房号',
      () => actions.keys('code'),
      { disabled },
    );
    rectButton(ctx, zones, 'join-room', distributed(last, 1, 2), '加入房间', () => actions.join(), {
      variant: 'mint',
      disabled,
    });
  }

  function waiting(ctx, safe, zones) {
    const room = state.room;
    const w = Math.min(410, safe.width - 56);
    const h = room.isHost ? 346 : 280;
    const x = safe.x + (safe.width - w) / 2,
      top = safe.y + (safe.height - h) / 2;
    const mid = x + w / 2;
    const row = (dy) => R(x, top + dy, w, 48);
    wood(ctx, inset(R(x, top, w, h), -17));
    text(ctx, '好友房  ·  ' + room.code, mid, top + 22, { size: 24, align: 'center', weight: 900 });
    const members = room.roster || [];
    roster(ctx, R(x, top + 53, w, 61), members, true);
    if (room.isHost) {
      const n = room.maxSeats || state.seats,
        seats = row(128),
        bots = row(180);
      rectButton(
        ctx,
        zones,
        'room-minus',
        distributed(seats, 0, 3),
        '席位 −',
        () => actions.configure({ maxSeats: n - 1 }),
        { disabled: n <= Math.max(2, members.length) },
      );
      text(ctx, n + ' 席', mid, seats.y + 22, { align: 'center', size: 16 });
      rectButton(
        ctx,
        zones,
        'room-plus',
        distributed(seats, 2, 3),
        '席位 +',
        () => actions.configure({ maxSeats: n + 1 }),
        { disabled: n >= maxSeats },
      );
      rectButton(
        ctx,
        zones,
        'room-bots',
        distributed(bots, 0, 2),
        '电脑补位',
        () => actions.configure({ fillBots: !room.fillBots }),
        { variant: 'toggle', selected: room.fillBots },
      );
      rectButton(
        ctx,
        zones,
        'room-ai',
        distributed(bots, 1, 2),
        state.available ? 'AI 大脑' : '普通电脑',
        actions.toggleAI,
        {
          variant: 'toggle',
          selected: state.roomAI && room.fillBots,
          disabled: !state.available || !room.fillBots,
        },
      );
    } else {
      text(ctx, '正在等房主开局', mid, top + 144, { align: 'center', size: 16 });
    }
    rectButton(ctx, zones, 'share-room', row(h - 104), '转发给微信好友', actions.share, {
      variant: 'primary',
    });
    rectButton(ctx, zones, 'leave-room', distributed(row(h - 48), 0, 2), '离开房间', actions.leave);
    rectButton(
      ctx,
      zones,
      'start-room',
      distributed(row(h - 48), 1, 2),
      state.pendingStart ? '开局中…' : room.isHost ? '开始好友局' : '等待房主',
      actions.startOnline,
      { variant: 'mint', disabled: !actions.canStart() },
    );
  }

  function paint(ctx, layout, zones, now) {
    const { width, height, header, modalSafe, lobby } = layout;
    const screen = R(0, 0, width, height);
    if (!imageCover(ctx, assets?.imageFor('bgLobby'), screen, 0.26)) {
      ctx.fillStyle = theme.ink;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.fillStyle = gradient(
      ctx,
      0,
      height,
      'rgba(22,15,12,0)',
      'rgba(22,15,12,.24)',
      'rgba(22,15,12,.74)',
    );
    ctx.fillRect(0, 0, width, height);
    box(ctx, inset(screen, 4), null, 'rgba(246,176,86,.76)', 15, 2);
    box(ctx, inset(screen, 8), null, 'rgba(239,179,96,.32)', 12, 1);
    const sound = R(header.x, header.y, 44, 44);
    rectButton(
      ctx,
      zones,
      'lobby-audio',
      sound,
      '',
      () => {
        audio?.setMuted?.(!audio.muted);
        actions.touched();
      },
      { round: true },
    );
    icon(ctx, audio?.muted ? 'muted' : 'music', sound.x + 22, sound.y + 21, 20, theme.gold);
    if (state.room) return waiting(ctx, modalSafe, zones);

    const narrow = (region) => inset(region, Math.max(15, (region.width - 436) / 2), 0);
    const masthead = narrow(lobby.masthead),
      tabs = narrow(lobby.tabs);
    const panel = narrow(lobby.panel),
      dock = narrow(lobby.dock);
    wood(ctx, R(tabs.x - 14, masthead.y - 10, tabs.width + 28, bottom(dock) - masthead.y + 18));
    paintTitle(ctx, masthead, lobby.hero, now, zones);
    box(ctx, inset(tabs, -4, -2), '#190f0c', '#805138', 24, 1);
    for (const [i, mode, label] of [
      [0, 'solo', '单机牌桌'],
      [1, 'online', '好友开房'],
    ]) {
      rectButton(
        ctx,
        zones,
        'mode-' + mode,
        distributed(tabs, i, 2),
        label,
        tap(() => actions.setMode(mode)),
        { variant: 'tab', selected: state.mode === mode, disabled: state.busy },
      );
    }
    if (state.mode === 'solo') solo(ctx, panel, zones);
    else join(ctx, panel, zones);
    const info = [
      ['open-codex', '卡牌图鉴', engine.keys.length + ' 张手绘全开放', actions.openCodex, 'cards'],
      ['open-guide', '玩法速览', '30 秒看懂规则', actions.openGuide, 'book'],
    ];
    info.forEach(([id, label, caption, action, symbol], i) => {
      const r = distributed(dock, i, 2, 8);
      rectButton(ctx, zones, id, r, '', tap(action), { variant: i ? 'secondary' : 'jade' });
      const x = r.x + Math.max(6, (r.width - 116) / 2);
      icon(ctx, symbol, x + 12, r.y + 22, 23, theme.gold);
      text(ctx, label, x + 32, r.y + 14, { size: 14, weight: 800, fill: theme.cream });
      text(ctx, caption, x + 32, r.y + 32, { size: 11.5, fill: '#efdbbf', maxWidth: r.width - 42 });
    });
  }
  return paint;
}
module.exports = { createLobbyPanel };
