'use strict';

const MIN_TOUCH = 44;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback) => Number.isFinite(value) ? value : fallback;
const rect = (x, y, width, height) => ({ x, y, width: Math.max(0, width), height: Math.max(0, height) });
const right = r => r.x + r.width;
const bottom = r => r.y + r.height;
const centered = (r, w, h) => rect(r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h);
const inset = (r, px, py = px) => rect(r.x + px, r.y + py, r.width - 2 * px, r.height - 2 * py);
const intersects = (a, b) => !!a && !!b &&
  a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y;
function contains(r, x, y) {
  return r && x >= r.x && x < right(r) && y >= r.y && y < bottom(r);
}

function computeLayout(metrics = {}) {
  const width = Math.max(1, num(metrics.width, 375));
  const height = Math.max(1, num(metrics.height, 667));
  const screen = metrics.safeArea || {};
  const left = clamp(num(screen.left, num(screen.x, 0)), 0, width - 1);
  const top = clamp(num(screen.top, num(screen.y, 0)), 0, height - 1);
  const safeRight = clamp(num(screen.right, left + num(screen.width, width - left)), left + 1, width);
  const safeBottom = clamp(num(screen.bottom, top + num(screen.height, height - top)), top + 1, height);
  const safe = rect(left, top, safeRight - left, safeBottom - top);
  const native = metrics.menuButton;
  let capsule = null;
  if (native) {
    const x = num(native.left, num(native.x, width));
    const y = num(native.top, num(native.y, 0));
    const w = num(native.width, num(native.right, x) - x);
    const h = num(native.height, num(native.bottom, y) - y);
    if (w > 0 && h > 0 && intersects(rect(0, 0, width, height), rect(x, y, w, h))) {
      capsule = rect(x, y, w, h);
    }
  }
  const margin = clamp(Math.round(width * 0.033), 8, 16);
  const leftEdge = safe.x + margin, innerWidth = Math.max(0, safe.width - 2 * margin);
  const topEdge = safe.y + Math.min(4, safe.height / 10);
  const horizontalBand = rect(leftEdge, topEdge, innerWidth, MIN_TOUCH);
  const blocked = intersects(capsule, horizontalBand);
  // When the capsule leaves insufficient width on the left, reserve the next row.
  const besideWidth = blocked ? Math.max(0, capsule.x - 46 - leftEdge) : innerWidth;
  const useNextRow = blocked && besideWidth < 156;
  const headerY = useNextRow ? Math.max(topEdge, bottom(capsule) + 5) : topEdge;
  const header = rect(leftEdge, headerY, useNextRow ? innerWidth : besideWidth, MIN_TOUCH);

  const contentY = Math.min(safeBottom, Math.max(bottom(header), capsule ? bottom(capsule) : 0) + 6);
  const contentBottom = Math.max(contentY, safeBottom - 8);
  const usable = contentBottom - contentY;
  // Use the same logical-pixel bands in all portrait scenes. Only expand on taller screens.
  const gap = usable < 572 ? 6 : 8;
  const compact = usable < 610;
  const frameBottom = contentBottom - clamp((usable - 580) * .38, 8, 102);
  const dock = rect(leftEdge, frameBottom - 50, innerWidth, 48);
  const panelH = usable < 510 ? 194 : compact ? 205 : 220;
  const panel = rect(leftEdge, dock.y - panelH - 6, innerWidth, panelH);
  const tabs = rect(leftEdge, panel.y - 50, innerWidth, 44);
  const mastH = usable < 510 ? 54 : compact ? 75 : 100;
  const masthead = rect(leftEdge, tabs.y - mastH, innerWidth, mastH);
  const hero = rect(leftEdge, contentY, innerWidth, masthead.y - contentY - 10);

  const oppH = clamp(Math.round(usable * .15), 76, 106);
  const handH = Math.min(187, Math.round(usable * .23));
  const actionH = clamp(Math.round(usable * .175), 110, 132);
  const opponents = rect(leftEdge, contentY, innerWidth, oppH);
  const hand = rect(leftEdge, contentBottom - handH, innerWidth, handH);
  const actions = rect(leftEdge, hand.y - actionH - gap, innerWidth, actionH);
  const arena = rect(leftEdge, bottom(opponents) + gap, innerWidth, actions.y - bottom(opponents) - 2 * gap);
  const dpr = clamp(num(metrics.dpr, num(metrics.pixelRatio, num(metrics.devicePixelRatio, 1))), 1, 3);
  const modalTop = capsule ? Math.max(safe.y, bottom(capsule)) : safe.y;
  const modalSafe = rect(safe.x,modalTop,safe.width,safeBottom-modalTop);
  return { width, height, dpr, safe, modalSafe, header, capsule, lobby: { masthead, hero, tabs, panel, dock },
    table: { opponents, arena, actions, hand } };
}

function buttonRow(region, count, gap = 6) {
  if (!Number.isInteger(count) || count <= 0 || region.height < MIN_TOUCH ||
      region.width < count * MIN_TOUCH + (count - 1) * gap) return [];
  const step = (region.width + gap) / count;
  return Array.from({ length: count }, (_, i) => rect(region.x + step * i, region.y, step - gap, region.height));
}

module.exports = { computeLayout, rect, right, bottom, inset, centered, intersects, contains, buttonRow, MIN_TOUCH };
