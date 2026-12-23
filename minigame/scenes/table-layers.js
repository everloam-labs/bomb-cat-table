'use strict';

const { createFrameLayer, createRegionLayer, copyRegion } = require('../ui/frame-layer.js');
const { highlightPress } = require('../ui/components/button.js');

// Only crop stable interactions. Keep the previous footprint for one frame
// so a rapid reversal, lift or interrupted return cannot leave a ghost.
function changedBand(bounds, view, mode, space, rail, input, pile) {
  const { actions, hand, opponents, arena } = bounds.table;
  if (mode === 'discard' || mode === 'reclaim')
    return { key: mode, top: space.host.y, bottom: space.host.y + space.host.height };
  if (mode === 'defuse')
    return { key: mode, top: space.host.y - 24, bottom: space.host.y + space.host.height + 24 };
  if (mode || !view.viewReady || !view.canAct || view.state.phase !== 'turn' ||
      view.selected.length || view.notice) return;
  const { drag, pressedId } = input.state;
  if (!drag) {
    if (pressedId && !pressedId.startsWith('hand-')) return;
    return rail.sliding
      ? { key: 'scroll', top: hand.y - 22, bottom: bounds.height }
      : { key: 'hand', top: actions.y - 20, bottom: bounds.height };
  }
  if (drag.id === 'draw' && pile) {
    const radius = Math.hypot(pile.width, pile.height) / 2 + 28;
    const y = pile.y + pile.height / 2 + Math.max(0, drag.dy);
    return { key: 'draw', top: y - radius, bottom: y + radius };
  }
  if (drag.id !== 'hand-' + rail.drag?.card.id) return;
  // On entering the target lane, restore the entire table for the path,
  // highlighted seat and any previous route.
  const card = rail.drag.drawn;
  const y = card.y + card.height / 2 + drag.dy;
  const radius = Math.hypot(card.width, card.height) * 0.55 + 38;
  if (!drag.released && Math.min(drag.y, y - radius) < opponents.y + opponents.height + 24) return;
  const hint = arena.y + arena.height * 0.34;
  return {
    key: drag.id + (drag.released ? ':back' : ':lift'),
    top: Math.min(y - radius, hint - 4),
    bottom: Math.max(y + radius, hint + 48),
  };
}

// The opaque desk restores the band, then the same clip applies to every
// transparent layer above it. The caller restores the context after painting.
function projectDesk(ctx, bounds, band, previous) {
  return (image, width, height, value, fresh) => {
    if (fresh || !band || band.key !== previous?.key) {
      ctx.drawImage(image, 0, 0, width, height);
      return;
    }
    const top = Math.min(previous.top, band.top);
    const bottom = Math.max(previous.bottom, band.bottom);
    const patch = copyRegion(ctx, image, bounds.dpr, {x:0, y:top, width, height:bottom-top});
    ctx.beginPath();
    ctx.rect(patch.x, patch.y, patch.width, patch.height);
    ctx.clip();
  };
}

// Local selection, scrolling, and the response clock change independently of
// the seats, piles and play history. Only the desk is opaque.
function createTableLayers(adapter, assets) {
  const fronts = createFrameLayer(adapter, {
    assets,
    transparent: true,
    maxPixels: 1.5 * 1024 * 1024,
  });
  const desk = createFrameLayer(adapter, { assets });
  const strip = createRegionLayer(adapter, assets, 1.5 * 1024 * 1024);
  const player = createRegionLayer(adapter, assets, 1.5 * 1024 * 1024);

  let choiceChanged = false, previous;

  function invalidate(kind) {
    choiceChanged = kind === 'choice';
    if (!choiceChanged) {
      desk.invalidate();
      fronts.release();
    }
    player.invalidate();
    strip.invalidate();
  }
  function release() {
    previous = undefined;
    choiceChanged = false;
    fronts.release();
    desk.release();
    player.release();
    strip.release();
  }

  function paint(
    ctx,
    bounds,
    { view, shake, fan, mode, rail, seconds, input, space, dynamic, pile, fixed },
    drawDesk,
    drawPlayer,
  ) {
    // While the fan spreads only its tracks move. The donor's home positions
    // stay valid until resize or transfer, when the hand starts to reflow.
    const cache = view.state && fan?.take === undefined && !shake.x && !shake.y;
    const { drag, pressedId } = input.state;
    rail.reuseFaces = cache && !fan && view.canAct && !mode && !drag && !rail.sliding;
    if (!view.dealShown && !rail.reuseFaces) fronts.release();
    const deskKey = space ? [space.surface, view.canAct, view.notice, mode, fixed].join(':') :
      mode === 'target' ? mode : fan ? 'fan:' + view.canAct : view.canAct;
    const band = cache && !dynamic ? changedBand(bounds, view, mode, space, rail, input, pile) : undefined;
    const last = previous?.revision === assets?.revision ? previous : undefined;
    const backdrop = desk.paint(ctx, bounds, cache ? deskKey : null, drawDesk,
      projectDesk(ctx, bounds, band, last));
    previous = band && { ...band, revision: assets?.revision };
    if (fixed !== undefined || (space && space.surface !== 'seats-hand')) return backdrop;
    if (!view.state || (!view.viewReady && view.state.p[0].alive)) return backdrop;
    const press = !mode && pressedId && backdrop.zones.find((z) => z.id === pressedId);
    if (press) highlightPress(ctx, press.rect);
    // A press or a new choice changes the controls for a single frame.
    // Draw it directly instead of flattening and copying the entire strip.
    const oneFrame = choiceChanged || pressedId?.startsWith('hand-');
    choiceChanged = false;
    const key =
      cache && !oneFrame
        ? [
            fan ? 'fan:' + fan.slot : drag?.id,
            space?.surface ?? mode === 'target',
            mode || press ? '' : pressedId,
            rail.sliding ? 'slide' : rail.scroll,
            view.canAct,
            seconds,
            view.notice,
          ].join(':')
        : null;
    const top = Math.max(0, Math.floor((bounds.table.actions.y - 12) * bounds.dpr) / bounds.dpr);
    const controls = player.paint(
      ctx,
      {
        x: 0,
        y: top,
        width: bounds.width,
        height: bounds.height - top,
        dpr: bounds.dpr,
      },
      key,
      drawPlayer,
    );
    return { zones: backdrop.zones.concat(controls.zones), landing: controls.landing };
  }
  // Until the hand opens there are no controls. Reuse their canvas for
  // opponent counts, leaving the desk intact throughout the animation.
  function counts(ctx, bounds, shown, draw) {
    const { opponents } = bounds.table;
    player.paint(
      ctx,
      {
        x: 0,
        y: Math.floor(opponents.y),
        width: bounds.width,
        height: Math.ceil(opponents.height + 12),
        dpr: bounds.dpr,
      },
      'deal:' + shown.slice(1).join(':'),
      draw,
    );
  }
  return { fronts, invalidate, release, paint, strip, counts };
}
module.exports = { createTableLayers };
