'use strict';

const { theme, box, text, clamp } = require('../theme.js');
const { rect, right, bottom, contains, MIN_TOUCH } = require('../layout.js');
const { drawButton } = require('./button.js');

function modalLayout(host, options = {}) {
  const margin = Math.min(10, Math.max(0, Math.min(host.width, host.height) / 18));
  const w = Math.min(host.width - 2 * margin, options.width ?? 412);
  const h = Math.min(host.height - 2 * margin, options.height ?? Math.round(host.height * 0.82));
  const panel = rect(host.x + (host.width - w) / 2, host.y + (host.height - h) / 2, w, h);
  const headH = Math.min(panel.height, 48);
  const footerH = clamp(options.footerHeight ?? 52, 0, Math.max(0, panel.height - headH));
  const header = rect(panel.x, panel.y, panel.width, headH);
  const body = rect(panel.x + 12, bottom(header), panel.width - 24, panel.height - headH - footerH);
  const close = rect(right(header) - MIN_TOUCH - 4, header.y + 2, MIN_TOUCH, Math.min(MIN_TOUCH, headH));
  const footer = rect(panel.x + 10, bottom(panel) - footerH, panel.width - 20, footerH);
  return { panel, header, body, close, footer, backdrop: options.backdrop || host };
}

function drawModal(ctx, host, options = {}) {
  const m = modalLayout(host, options);
  ctx.save();
  ctx.fillStyle = '#0b17149e';
  ctx.fillRect(m.backdrop.x, m.backdrop.y, m.backdrop.width, m.backdrop.height);
  box(ctx, rect(m.panel.x, m.panel.y + 3, m.panel.width, m.panel.height), theme.shadow, null, 20);
  box(ctx, m.panel, theme.feltDeep, theme.ink, 20, 2.5);
  box(ctx, rect(m.panel.x + 2, m.panel.y + 2, m.panel.width - 4, m.panel.height - 4), null, theme.woodHigh, 18, 1);
  text(ctx, options.title, m.header.x + 15, m.header.y + m.header.height / 2, {
    align: 'left', size: theme.fontTitle, weight: 800, maxWidth: Math.max(1, m.header.width - 66)
  });
  if (options.closable !== false) drawButton(ctx, m.close, { label: '×', variant: 'tab', fontSize: 24 });
  if (m.footer.height) {
    ctx.fillStyle = theme.wood;
    ctx.fillRect(m.footer.x, m.footer.y, m.footer.width, 1);
  }
  ctx.restore();
  const closeAction = typeof options.onClose === 'function' && options.closable !== false ? options.onClose : null;
  const scope = options.scope ?? options.title;
  const zones = closeAction ? [
    { id: 'modal-backdrop', scope, rect: m.backdrop, onTap: e => { if (!contains(m.panel, e.x, e.y)) closeAction(e); } },
    { id: 'modal-close', scope, rect: m.close, onTap: closeAction }
  ] : [{ id: 'modal-backdrop', scope, rect: m.backdrop }];
  return { ...m, zones };
}

module.exports = { drawModal, modalLayout };
