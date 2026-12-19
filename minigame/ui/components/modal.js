'use strict';

const { theme, box, text, clamp, roundedRect, linear, drop } = require('../theme.js');
const { rect, right, bottom, contains, MIN_TOUCH } = require('../layout.js');
const { drawButton } = require('./button.js');

function modalLayout(host, options = {}) {
  const margin = Math.min(10, Math.max(0, Math.min(host.width, host.height) / 18));
  const w = Math.min(host.width - 2 * margin, options.width ?? 412);
  const h = Math.min(host.height - 2 * margin, options.height ?? Math.round(host.height * 0.82));
  const panel = rect(host.x + (host.width - w) / 2, host.y + (host.height - h) / 2, w, h);
  const headH = Math.min(panel.height, options.headerHeight ?? 48);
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
  const p = m.panel, radius = 22;
  ctx.save();
  drop(ctx, '#100906aa', 48, 0, 20);
  box(ctx, rect(p.x - 5, p.y - 5, p.width + 10, p.height + 10), '#251912', null, radius + 5);
  ctx.restore();
  box(ctx, rect(p.x, p.y + 9, p.width, p.height), '#68371c', null, radius);
  box(ctx, rect(p.x - 2, p.y - 2, p.width + 4, p.height + 4), '#d2954c', null, radius + 2);
  box(ctx, p, linear(ctx, p, 155, [[0,'#274a3b'],[1,'#15291f']], '#274a3b'), theme.ink, radius, 2);
  ctx.save();
  roundedRect(ctx, p, radius); ctx.clip();
  box(ctx, m.header, linear(ctx, m.header, 180, [[0,'#503528'],[1,'#322019']], '#322019'),
    theme.ink, 0, 2);
  if (m.footer.height) {
    ctx.fillStyle = linear(ctx,m.footer,180,[[0,'#15291f00'],[.2,'#15291f'],[1,'#15291f']],'#15291f');
    ctx.fillRect(m.footer.x,m.footer.y,m.footer.width,m.footer.height);
  }
  ctx.restore();
  text(ctx, options.title, m.header.x + 19, m.header.y + m.header.height / 2, {
    color: '#ffde94', align: 'left', size: 20, weight: 950,
    maxWidth: Math.max(1, m.header.width - 72)
  });
  if (options.closable !== false) drawButton(ctx, m.close, { label: '×', variant: 'secondary', fontSize: 24 });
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
