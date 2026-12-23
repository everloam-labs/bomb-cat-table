'use strict';

const { createFrameLayer, createRegionLayer } = require('../ui/frame-layer.js');
const { highlightPress } = require('../ui/components/button.js');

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

  let choiceChanged = false;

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
    choiceChanged = false;
    fronts.release();
    desk.release();
    player.release();
    strip.release();
  }

  function paint(
    ctx,
    bounds,
    { view, shake, fan, mode, rail, seconds, input, space },
    drawDesk,
    drawPlayer,
  ) {
    const cache = view.state && !fan && !shake.x && !shake.y;
    const { drag, pressedId } = input.state;
    rail.reuseFaces = cache && view.canAct && !mode && !drag && !rail.sliding;
    if (!view.dealShown && !rail.reuseFaces) fronts.release();
    const deskKey = space ? [space.surface, view.canAct, view.notice].join(':') : view.canAct;
    const backdrop = desk.paint(ctx, bounds, cache ? deskKey : null, drawDesk);
    if (space && space.surface !== 'seats-hand') return backdrop;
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
            drag?.id,
            space?.surface ?? mode === 'target',
            mode || press ? '' : pressedId,
            rail.sliding ? 'slide' : rail.scroll,
            view.canAct,
            seconds,
            view.notice,
          ].join(':')
        : null;
    const top = Math.max(0, Math.floor(bounds.table.actions.y - 12));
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
