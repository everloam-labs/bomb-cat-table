'use strict';

const { clearShadow, theme, box, text, clamp, roundedRect, gradient } = require('../theme.js');
const { rect, right, bottom, contains, MIN_TOUCH, inset } = require('../layout.js');
const { drawButton } = require('./button.js');

function modalLayout(host, options = {}) {
  const margin = Math.min(10, Math.max(0, Math.min(host.width, host.height) / 18));
  const w = Math.min(host.width - 2 * margin, options.width ?? 412);
  const h = Math.min(host.height - 2 * margin, options.height ?? Math.round(host.height * 0.82));
  const panel = rect(host.x + (host.width - w) / 2, host.y + (host.height - h) / 2, w, h);
  const headH = Math.min(panel.height, panel.height < 545 ? 50 : 60);
  const footerH = clamp(options.footerHeight ?? 52, 0, Math.max(0, panel.height - headH));
  const header = rect(panel.x, panel.y, panel.width, headH);
  const body = rect(panel.x + 12, bottom(header), panel.width - 24, panel.height - headH - footerH);
  const close = rect(right(header) - MIN_TOUCH - 4, header.y + (headH - MIN_TOUCH) / 2, MIN_TOUCH, Math.min(MIN_TOUCH, headH));
  const footer = rect(panel.x + 10, bottom(panel) - footerH, panel.width - 20, footerH);
  return { panel, header, body, close, footer, backdrop: options.backdrop || host };
}

function drawBackdrop(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(14, 10, 15, 0.69)';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawModal(ctx, host, options = {}) {
  const m = modalLayout(host, options);
  ctx.save();
  if (options.dim !== false) drawBackdrop(ctx, ctx.canvas?.width || host.x + host.width,
    ctx.canvas?.height || host.y + host.height);
  // Only the narrow rim is visible. Native shadowBlur would filter the
  // entire full-screen bitmap whenever a sheet opened or changed tabs.
  clearShadow(ctx);
  const rim = { ...m.panel, y: m.panel.y + 9 };
  for (const width of [32, 24, 16, 10, 5])
    box(ctx, rim, null, 'rgba(17,9,4,.09)', 23, width);
  box(ctx, { ...m.panel, y: m.panel.y + 6 }, '#643719', '#170c09', 23);
  const felt = gradient(ctx,m.panel.y,m.panel.height,'#274c3f','#1a392f','#102720');
  box(ctx,m.panel,felt,'#dca25c',22,2);
  roundedRect(ctx,m.panel,22);ctx.clip();
  ctx.fillStyle = gradient(ctx, m.header.y, m.header.height, '#573a29', '#3a241b', '#2a1b16');
  ctx.fillRect(m.header.x, m.header.y, m.header.width, m.header.height);
  ctx.fillStyle = '#170e0b';
  ctx.fillRect(m.header.x, m.body.y - 1, m.header.width, 2);
  box(ctx, inset(m.panel, 2), null, '#21130d', 20, 2);
  box(ctx, inset(m.panel, 4), null, 'rgba(255,212,129,.25)', 18, 1);
  text(ctx, options.title, m.header.x + 15, m.header.y + m.header.height / 2, {
    align: 'left', color:"#ffe095", size: 20, weight: 800, maxWidth: Math.max(1, m.header.width - 66)
  });
  if (options.closable !== false) drawButton(ctx, m.close, { label: '×', variant: 'tab', fontSize: 24 });
  ctx.restore();
  const closeAction = typeof options.onClose === 'function' && options.closable !== false ? options.onClose : null;
  const scope = options.scope ?? options.title;
  const zones = closeAction ? [
    { id: 'modal-backdrop', scope, rect: m.backdrop, onTap: e => { if (!contains(m.panel, e.x, e.y)) closeAction(e); } },
    { id: 'modal-close', scope, rect: m.close, onTap: closeAction }
  ] : [{ id: 'modal-backdrop', scope, rect: m.backdrop }];
  return { ...m, zones };
}

module.exports = { drawModal, modalLayout, drawBackdrop };
