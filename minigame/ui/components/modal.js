'use strict';

const { clearShadow, theme, box, text, clamp, roundedRect } = require('../theme.js');
const { rect, right, bottom, contains, MIN_TOUCH } = require('../layout.js');
const { drawButton } = require('./button.js');

function modalLayout(host, options = {}) {
  const margin = Math.min(10, Math.max(0, Math.min(host.width, host.height) / 18));
  const w = Math.min(host.width - 2 * margin, options.width ?? 412);
  const h = Math.min(host.height - 2 * margin, options.height ?? Math.round(host.height * 0.82));
  const panel = rect(host.x + (host.width - w) / 2, host.y + (host.height - h) / 2, w, h);
  const headH = Math.min(panel.height, 60);
  const footerH = clamp(options.footerHeight ?? 52, 0, Math.max(0, panel.height - headH));
  const header = rect(panel.x, panel.y, panel.width, headH);
  const body = rect(panel.x + 12, bottom(header), panel.width - 24, panel.height - headH - footerH);
  const close = rect(right(header) - MIN_TOUCH - 4, header.y + 8, MIN_TOUCH, Math.min(MIN_TOUCH, headH));
  const footer = rect(panel.x + 10, bottom(panel) - footerH, panel.width - 20, footerH);
  return { panel, header, body, close, footer, backdrop: options.backdrop || host };
}

function drawModal(ctx, host, options = {}) {
  const m = modalLayout(host, options);
  ctx.save();
  ctx.fillStyle = 'rgba(16, 14, 32, 0.651)';
  ctx.fillRect(0,0,ctx.canvas?.width||host.x+host.width,ctx.canvas?.height||host.y+host.height);
  ctx.save();
  ctx.shadowColor='rgba(17, 9, 4, 0.741)';ctx.shadowBlur=25;ctx.shadowOffsetY=9;
  box(ctx,{...m.panel,y:m.panel.y+6},'#643719','#170c09',23);
  ctx.restore();
  clearShadow(ctx);
  box(ctx,m.panel,'#1b3b2f','#c89352',22,2);
  roundedRect(ctx,m.panel,22);ctx.clip();
  const grad=ctx.createLinearGradient?.(0,m.header.y,0,m.body.y);
  if(grad){grad.addColorStop(0,'#54382a');grad.addColorStop(1,'#301e18');}
  ctx.fillStyle=grad||'#362119';ctx.fillRect(m.header.x,m.header.y,m.header.width,m.header.height);
  box(ctx,{...m.panel,x:m.panel.x+2,y:m.panel.y+2,width:m.panel.width-4,height:m.panel.height-4},null,'#1e1410',20,2);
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

module.exports = { drawModal, modalLayout };
