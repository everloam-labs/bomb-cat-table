'use strict';

const { drawModal } = require('../ui/components/modal.js');
const { drawButton } = require('../ui/components/button.js');

const TRACKS = Object.freeze([
  { id: 'sound', label: '桌面拟音', hint: '出牌、摸牌、洗牌与碰撞' },
  { id: 'voice', label: '情绪语音', hint: '炸弹、泻火、否决语音包' },
  { id: 'bgm', label: '夜市配乐', hint: '8 小节五声夜市循环 BGM' },
]);
const STEPS = [0, 0.3, 0.65, 1];
const R = (x, y, width, height) => ({ x, y, width, height });

function createAudioModal({ audio, onClose, invalidate } = {}) {
  function render(ctx, safe, zones) {
    const state = audio?.getAudioState?.() ?? {
      sound: { enabled: true, volume: 0.85 },
      voice: { enabled: true, volume: 0.85 },
      bgm: { enabled: true, volume: 0.35 },
    };
    const { body, footer, close, backdrop, panel } = drawModal(ctx, safe, {
      title: '音频设置（三轨独立）',
      width: Math.min(safe.width - 14, 420),
      height: Math.min(safe.height - 20, 410),
      footerHeight: 58,
    });
    if (backdrop) {
      zones.push({
        id: 'audio-backdrop', rect: backdrop,
        onTap: e => {
          if (panel && (e.x < panel.x || e.x > panel.x + panel.width || e.y < panel.y || e.y > panel.y + panel.height)) {
            onClose?.();
          }
        },
      });
    }
    if (panel) zones.push({ id: 'audio-panel', rect: panel, onTap: () => {} });
    if (close) zones.push({ id: 'audio-close', rect: close, onTap: () => onClose?.() });

    const rowH = Math.min(92, Math.floor((body.height - 12) / 3));
    TRACKS.forEach((tr, idx) => {
      const y = body.y + idx * (rowH + 6);
      const info = state[tr.id] || { enabled: true, volume: 0.8 };
      ctx.save();
      ctx.fillStyle = '#122921d8';
      ctx.strokeStyle = '#231917';
      ctx.lineWidth = 2;
      ctx.fillRect(body.x + 2, y, body.width - 4, rowH);
      ctx.strokeRect(body.x + 2, y, body.width - 4, rowH);
      ctx.fillStyle = '#ffe399';
      ctx.font = '800 14px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(tr.label, body.x + 12, y + 8);
      ctx.fillStyle = '#bfd8ce';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(tr.hint, body.x + 12, y + 27);
      ctx.restore();

      const toggleR = R(body.x + body.width - 82, y + 6, 70, 34);
      drawButton(ctx, toggleR, {
        label: info.enabled ? '开启' : '静音',
        variant: info.enabled ? 'primary' : 'secondary',
        selected: info.enabled,
      });
      zones.push({
        id: 'audio-toggle-' + tr.id, rect: toggleR,
        onTap: () => {
          audio?.toggleTrack?.(tr.id);
          audio?.playSfx?.('tap');
          invalidate?.();
        },
      });

      const volY = y + 46, gap = 6;
      const bw = Math.floor((body.width - 24 - gap * (STEPS.length - 1)) / STEPS.length);
      STEPS.forEach((v, i) => {
        const vr = R(body.x + 12 + i * (bw + gap), volY, bw, 36);
        const active = info.enabled && Math.abs(info.volume - v) <= 0.18;
        drawButton(ctx, vr, {
          label: Math.round(v * 100) + '%',
          variant: 'tab',
          selected: active,
        });
        zones.push({
          id: 'audio-vol-' + tr.id + '-' + i, rect: vr,
          onTap: () => {
            if (!info.enabled && v > 0) audio?.toggleTrack?.(tr.id);
            audio?.setTrackVolume?.(tr.id, v);
            if (tr.id === 'bgm' && v > 0) audio?.unlock?.();
            audio?.playSfx?.('tap');
            invalidate?.();
          },
        });
      });
    });

    const closeBtn = R(footer.x + 4, footer.y + 4, footer.width - 8, 44);
    drawButton(ctx, closeBtn, { label: '完成', variant: 'primary' });
    zones.push({ id: 'audio-done', rect: closeBtn, onTap: () => onClose?.() });
  }
  return { render };
}

module.exports = { createAudioModal, TRACKS };
