'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../minigame/core/engine.js');
const cardMeta = require('../minigame/core/card-meta.js');
const { computeLayout, rect, right, bottom, intersects, buttonRow, MIN_TOUCH } = require('../minigame/ui/layout.js');
const { createInput, LONG_PRESS_MS } = require('../minigame/ui/input.js');
const { createAssetPool } = require('../minigame/ui/assets.js');
const { theme } = require('../minigame/ui/theme.js');
const { drawCard, drawArtTile, cardFaceLayout, cardHeight } = require('../minigame/ui/components/card-view.js');
const { drawButton } = require('../minigame/ui/components/button.js');
const { drawModal, modalLayout } = require('../minigame/ui/components/modal.js');
const { drawAvatar, drawEmote, portraitFor } = require('../minigame/ui/components/avatar.js');
const { drawToast } = require('../minigame/ui/components/toast.js');

function recordingContext() {
  const ctx = { calls: [], styleStack: [], fillStyle: '', strokeStyle: '', globalAlpha: 1 };
  const record = key => (...args) => ctx.calls.push([key, ...args]);
  for (const key of ['beginPath','moveTo','lineTo','quadraticCurveTo','closePath',
    'arc','clip','translate','rotate','drawImage','fillText']) ctx[key] = record(key);
  ctx.save = () => ctx.styleStack.push([ctx.globalAlpha, ctx.fillStyle, ctx.strokeStyle]);
  ctx.restore = () => {
    assert(ctx.styleStack.length, 'restore without save');
    [ctx.globalAlpha, ctx.fillStyle, ctx.strokeStyle] = ctx.styleStack.pop();
  };
  ctx.fill = () => ctx.calls.push(['fill', ctx.fillStyle]);
  ctx.stroke = () => ctx.calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth]);
  ctx.fillRect = (...args) => ctx.calls.push(['fillRect', ctx.fillStyle, ...args]);
  return ctx;
}

function inner(r, host) {
  assert(r.x >= host.x && r.y >= host.y && right(r) <= right(host) + 1e-8 &&
    bottom(r) <= bottom(host) + 1e-8, JSON.stringify({ r, host }));
}
test('layout: three portrait sizes leave safe hit zones, avoid the capsule and cap DPR', () => {
  for (const [width,height,top,bottomInset] of [[375,667,20,0],[390,844,47,34],[430,932,59,34]]) {
    const m = computeLayout({ width, height, safeArea: { top, left: 0, right: width, bottom: height - bottomInset },
      menuButton: { left: width - 99, right: width - 10, top: top + 6, bottom: top + 37 }, devicePixelRatio: 3 });
    assert.equal(m.dpr, 2);
    assert.equal(intersects(m.header, m.capsule), false);
    const groups = [buttonRow(m.header, 4), buttonRow(m.lobby.tabs, 2),
      buttonRow({ ...m.lobby.panel, height: 44 }, 7), buttonRow(m.lobby.dock, 2), buttonRow(m.table.actions, 3)];
    assert.deepEqual(groups.map(g => g.length), [4,2,7,2,3]);
    for (const group of groups) {
      for (const r of group) {
        inner(r, m.safe); assert.equal(intersects(r, m.capsule), false);
        assert(r.width >= MIN_TOUCH && r.height >= MIN_TOUCH);
        for (const other of group) if (r !== other) assert.equal(intersects(r, other), false);
      }
    }
    for (const region of Object.values(m.table).concat(Object.values(m.lobby))) inner(region, m.safe);
  }
});
test('layout: a capsule with no room on the left puts controls below', () => {
  const m = computeLayout({ width: 375, height: 667, safeArea: { x: 21, y: 20, width: 354, height: 621 },
    menuButton: { x: 69, y: 22, width: 296, height: 35 }, pixelRatio: 1.5 });
  assert(m.header.y >= bottom(m.capsule)); assert.equal(m.dpr, 1.5); inner(m.header, m.safe);
  assert.equal(buttonRow(rect(0, 0, 86, 44), 2).length, 0, 'cannot manufacture undersized hits');
});
test('card-view paints all engine cards using shared tokens, not a second color roster', () => {
  const kinds = new Set();
  assert.equal(engine.keys.length, 21);
  for (const type of engine.keys) {
    const ctx = recordingContext();
    const image = { width: 256, height: 256 };
    const result = drawCard(ctx, rect(25, 30, 84, 126), { type, image, selected: true, angle: 0.21 });
    const kind = cardMeta.cardKind(type);
    kinds.add(kind);
    assert(result.rect.y < 30);
    assert.equal(result.stock, theme.cardStocks[kind]);
    assert(ctx.calls.some(call => call[0] === 'fill' && call[1] === result.stock.faceStock), type);
    assert(ctx.calls.some(call => call[0] === 'fillText' && call[1] === engine.name(type)), type);
    assert(ctx.calls.some(call => call[0] === 'drawImage' && call[1] === image), type);
    assert(ctx.calls.some(call => call[0] === 'stroke' && call[1] === (kind==='bomb' ? '#141013' : theme.ink) && call[2] === 2), type);
    assert.equal(ctx.styleStack.length, 0);
  }
  assert.deepEqual([...kinds].sort(), ['action','bomb','cat','defuse']);
  for (const type of ['reverse', 'swap_tb', 'swap_hand', 'catomic']) {
    const ctx = recordingContext();
    const result = drawCard(ctx, rect(0, 0, 80, 120), { type });
    assert.equal(result.stock, theme.cardStocks.action);
  }
});
test('card-view draws a safe missing-art placeholder, clipped index and hidden back', () => {
  const ctx = recordingContext();
  drawCard(ctx, rect(0, 0, 90, 120), { type: 'bomb', back: true });
  assert(!ctx.calls.some(call => call[0] === 'fillText'), 'hidden card should not reveal title');
  drawCard(ctx, rect(0, 0, 16, 120), { type: 'bomb', indexOnly: true });
  assert(ctx.calls.some(call => call[0] === 'fillText' && call[1] === '炸'));
  assert.equal(ctx.styleStack.length, 0);
});
test('hidden backs use identical paint and returned metadata for every face type', () => {
  const expected = recordingContext();
  const area = rect(12, 14, 72, 115);
  const backImage = { width: 192, height: 290 };
  const frontImage = { width: 256, height: 256 };
  const neutral = drawCard(expected, area, { back: true, backImage });
  assert.equal(neutral.kind, 'back');
  assert.equal(neutral.stock, theme.cardBack);
  for (const type of engine.keys) {
    const ctx = recordingContext();
    assert.deepEqual(drawCard(ctx, area, { type, back: true, backImage, image: frontImage }), neutral);
    assert.deepEqual(ctx.calls, expected.calls, 'paint must not vary by concealed face: ' + type);
    assert(ctx.calls.every(call => call[0] !== 'drawImage' || call[1] === backImage));
  }
});
test('shared components render and keep full hit rect when a CTA compresses', () => {
  const ctx = recordingContext(), area = rect(20, 20, 180, 50);
  const up = drawButton(ctx, area, { variant: 'primary', label: '开局' });
  const down = drawButton(ctx, area, { variant: 'primary', label: '开局', pressed: true });
  assert.equal(down.face.y - up.face.y, 2.5);
  assert(down.contains(20, 20));
  assert(!drawButton(ctx, area, { disabled: true }).contains(20, 20));
  drawButton(ctx, area, { variant: 'toggle', label: '音效', selected: true });
  let closed = 0;
  const host = rect(0, 20, 375, 647);
  const modal = drawModal(ctx, host, { title: '选择一张', width: 320, height: 420,
    onClose: () => { ++closed; } });
  assert.deepEqual(modal.panel, modalLayout(host, { width: 320, height: 420 }).panel);
  inner(modal.close, modal.panel);
  assert(!intersects(modal.close, modal.body));
  modal.zones[0].onTap({ x: modal.panel.x + 2, y: modal.panel.y + 5 });
  assert.equal(closed, 0, 'inside panel should not dismiss');
  modal.zones[0].onTap({ x: 1, y: 21 });
  modal.zones[1].onTap({});
  assert.equal(closed, 2);
  drawAvatar(ctx, rect(0, 0, 56, 66), { label: '团子', count: 4, bombs: 1,
    due: 2, active: true, bubble: '来出牌！', pulse: 0.25 });
  assert(ctx.calls.some(call => call[0] === 'fillText' && call[1] === '来出牌！'));
  assert.equal(drawToast(ctx, area, { message: '发牌完成', variant: 'success' }).interactive, false);
  assert.equal(ctx.styleStack.length, 0);
});
const pointer = (x, y, time, id = 0) => ({ x, y, time, id });
test('input: topmost tap only, and long press fires at 430ms without a second tap', () => {
  const input = createInput({ autoLongPress: false });
  let taps = 0, presses = 0;
  input.setZones([{ id: 'behind', rect: rect(0, 0, 100, 100), onTap: () => assert.fail('behind') },
    { id: 'top', rect: rect(0, 0, 100, 100), onTap: () => { ++taps; },
      onLongPress: e => { assert.equal(e.zone.id, 'top'); ++presses; } }]);
  assert(input.start(pointer(50, 50, 0)));
  assert.equal(input.state.pressedId, 'top');
  assert(input.end(pointer(50, 50, 100)));
  assert.equal(taps, 1);
  input.start(pointer(50, 50, 500));
  input.tick(500 + LONG_PRESS_MS - 1);
  assert.equal(presses, 0);
  input.tick(500 + LONG_PRESS_MS);
  input.end(pointer(50, 50, 980));
  assert.equal(presses, 1);
  assert.equal(taps, 1);
});
test('input: upward threshold routes one swipe; under-threshold and rejected releases spring back', () => {
  let allowed = true, swipes = 0, paints = 0;
  const input = createInput({ invalidate: () => { ++paints; }, autoLongPress: false });
  input.setZones([{ id: 'card', kind: 'card', rect: rect(0, 100, 100, 100),
    onTap: () => assert.fail('drag must not tap'), onSwipe(e) {
      assert(e.dy < -44); ++swipes; return allowed;
    } }]);
  input.start(pointer(30, 150, 0)); input.move(pointer(35, 117, 20));
  assert.equal(input.state.drag.dy, -33);
  input.end(pointer(35, 117, 21));
  assert(input.state.drag.released); assert.equal(swipes, 0);
  assert(input.tick(80)); assert(!input.tick(300));
  assert.equal(input.state.drag, null);
  input.start(pointer(30, 150, 400)); input.end(pointer(36, 88, 425));
  assert.equal(swipes, 1); assert.equal(input.state.drag, null);
  allowed = false; input.start(pointer(30, 150, 500)); input.end(pointer(30, 78, 515));
  assert.equal(swipes, 2); assert.equal(input.state.drag.released, true);
  assert(paints > 5);
});
test('input: modal scroll clamps and settles, horizontal hand scroll does not play, removed zone cancels', () => {
  const input = createInput({ autoLongPress: false, reducedMotion: false });
  let offset = 15;
  const scroll = { id: 'modal', kind: 'scroll', rect: rect(0, 0, 170, 170), scrollMax: 40,
    scrollOffset: () => offset, onScroll: value => { offset = value; } };
  input.setZones([scroll]); input.start(pointer(50, 65, 0)); input.end(pointer(50, 10, 25));
  assert.equal(offset, 40); input.tick(50); assert.equal(offset, 40);
  input.start(pointer(50, 65, 60)); input.end(pointer(50, 130, 85));
  assert.equal(offset, 0); input.tick(111); assert.equal(offset, 0);
  offset = 4;
  input.setZones([{ ...scroll, kind: 'card', axis: 'x', onSwipe: () => assert.fail('horizontal hand acted') }]);
  input.start(pointer(80, 130, 200)); input.move(pointer(52, 119, 219)); input.end(pointer(52, 119, 221));
  assert.equal(offset, 32);
  input.start(pointer(80, 130, 300)); input.move(pointer(80, 99, 325));
  assert(input.state.drag);
  input.setZones([]); assert.equal(input.state.drag, null);
  assert.equal(input.end(pointer(80, 40, 337)), false);
  assert.equal(input.tick(500), false, 'static input must not request another frame');
});
test('assets cache decoded images and fail safely while reporting bounded preload progress', async () => {
  let created = 0, changes = 0;
  const items = [], progress = [];
  const manifest = require('../minigame/assets/manifest.json');
  const pool = createAssetPool({ manifest, createImage() {
    ++created;
    const asset = { width: 128, height: 128, set src(path) { items.push(path);
      if (path === 'missing.png') this.onerror(); else this.onload(); } };
    return asset;
  }, onChange() { ++changes; } });
  const art = engine.C.bomb.art;
  const one = pool.imageFor('card', art);
  assert(one && pool.imageFor('cards', art) === one);
  assert.equal(created, 1);
  assert.equal(pool.resolve('card', art), manifest.cards[art].path);
  assert.strictEqual(pool.imageFor('avatars', '__unknown__'), null);
  const result = await pool.preload([['cards', art], ['avatars', 1], 'missing.png', 'missing.png'], p => progress.push(p));
  assert.equal(created, 3); assert.equal(changes, 3);
  assert.equal(result[2], null); assert.equal(progress.at(-1).progress, 1);
  assert.equal(items.length, 3); assert(items[1].startsWith('assets/'));
});

test('input: momentum advances inside scroll bounds, and dynamic modal removal cancels it', () => {
  const input = createInput({ autoLongPress: false });
  let offset = 12;
  input.setZones([{ id: 'list', rect: rect(0, 0, 160, 160), kind: 'scroll',
    scrollMax: 500, scrollOffset: () => offset, onScroll(value) {
      offset = value;
      if (value > 53) input.setZones([]);
    } }]);
  input.start(pointer(30, 130, 0)); input.move(pointer(30, 90, 40));
  input.end(pointer(30, 90, 41)); assert.equal(offset, 52);
  assert.equal(input.tick(57), false, 'removing the scrolling modal cancels frame requests');
  assert(offset > 53 && offset < 70);
});
test('input: reduced motion keeps legal actions and snaps rejected swipes without frames', () => {
  const input = createInput({ autoLongPress: false, reducedMotion: true });
  let swipes = 0;
  input.setZones([{ id: 'card', kind: 'card', rect: rect(0, 100, 80, 100),
    onSwipe: () => { ++swipes; return false; } }]);
  input.start(pointer(60, 150, 0)); input.move(pointer(60, 80, 20));
  input.end(pointer(60, 80, 22));
  assert.equal(swipes, 1); assert.equal(input.state.drag, null); assert(!input.tick(30));
});

test('input scopes cancel same-ID releases after overlay/turn changes but not a repaint', () => {
  const input = createInput({ autoLongPress: false });
  const hits = [];
  const target = label => ({ id: 'close', rect: rect(0, 0, 44, 44), onTap: () => hits.push(label) });
  input.setZones([target('ignored paint')], 'rules:summary');
  input.start(pointer(12, 10, 0));
  input.setZones([target('same logical context')], 'rules:summary');
  input.end(pointer(12, 10, 20));
  assert.deepEqual(hits, ['same logical context']);
  input.start(pointer(12, 10, 30));
  input.setZones([target('new modal')], 'rules:advanced');
  assert.equal(input.state.pressedId, null);
  assert.equal(input.end(pointer(12, 10, 40)), false);
  assert.deepEqual(hits, ['same logical context']);
  input.start(pointer(12, 10, 50));
  input.end(pointer(12, 10, 65));
  assert.deepEqual(hits, ['same logical context', 'new modal']);
});
test('input rejects release after swapping modal default-scoped repeated close controls', () => {
  const input = createInput({ autoLongPress: false }), ctx = recordingContext();
  const host = rect(0, 0, 375, 667);
  let closed = 0;
  const first = drawModal(ctx, host, { title: '图鉴', onClose: () => assert.fail('old modal closed') });
  const second = drawModal(ctx, host, { title: '规则', onClose: () => { ++closed; } });
  const { x, y } = first.close;
  input.setZones(first.zones);
  input.start(pointer(x + 2, y + 2, 0));
  input.setZones(second.zones);
  assert.equal(input.end(pointer(x + 2, y + 2, 15)), false);
  assert.equal(closed, 0);
  input.start(pointer(x + 2, y + 2, 30));
  input.end(pointer(x + 2, y + 2, 45));
  assert.equal(closed, 1);
});

test('web card calibration: 154:224 face, 21%/76% art, centered exact icon, measured exposure', () => {
  const w = 92, h = cardHeight(w);
  assert.equal(h / w, 224 / 154);
  const wide = cardFaceLayout(w,h,'攻击');
  assert.equal(wide.art.x, 2 + (w - 4) * .02);
  assert.equal(wide.art.y, 2 + (h - 4) * .21);
  assert.equal(wide.art.width, (w - 4) * .96);
  assert.equal(wide.art.height,(h - 4) * .76);
  assert.equal(wide.corner.y, .06 * h);
  assert.equal(wide.iconSize, (w - 4) * .15);
  const five = cardFaceLayout(w,h,'暗吻九命猫',38);
  assert.equal(five.twoRows,true);
  assert.equal(cardFaceLayout(w,h,'聚雷术',34).showIcon,false);
  assert(wide.fontSize > cardFaceLayout(w,h,'暗吻九命猫').fontSize);
  const icon = {width:64,height:64}, art = {width:256,height:256};
  const ctx = recordingContext();
  ctx.measureText = title => ({width:Array.from(title).length * 14});
  const draw = drawCard(ctx,rect(0,40,w,h),{type:'attack',icon,image:art,selected:true,lift:17,pivot:.85});
  assert.equal(draw.rect.y,23);
  const tip = ctx.calls.find(c=>c[0]==='drawImage'&&c[1]===icon);
  const title = ctx.calls.find(c=>c[0]==='fillText'&&c[1]==='攻击');
  assert(tip && title && tip[2]<title[2]);
  assert(Math.abs((tip[2] + title[2] + 28)/2 - w/2)<.01, 'glyph plus label are centered as a group');
  assert(ctx.calls.some(c=>c[0]==='stroke'&&c[1]==='#ffdc71'&&c[2]===3));
  drawArtTile(ctx,rect(10,10,56,56),{image:art});
  assert(ctx.calls.some(c=>c[0]==='drawImage'&&c[1]===art&&c[4]===50&&c[5]===50));
});
test('web pine, wood and three actionable palettes preserve gradient stops and ink lip', () => {
  const ctx = recordingContext();
  const gradients = [];
  ctx.createLinearGradient = (...xy) => {
    const stops = []; gradients.push({xy,stops}); return {addColorStop:(at,color)=>stops.push([at,color])};
  };
  const area = rect(10,10,180,46);
  [
    ['primary','#ffe59a','#ffc04e'],['cool','#b8f5cd','#76d6ab'],['hot','#ff9072','#ef5145'],
    ['secondary','#503528','#322019'],['dockArt','#335b4c','#1b392e']
  ].forEach(([variant,top,bottom])=>{
    drawButton(ctx,area,{label:'查看',subtitle:variant==='dockArt'?'夜市猫团':undefined,variant});
    assert.deepEqual(gradients.at(-1).stops,[[0,top],[1,bottom]]);
  });
  drawModal(ctx,rect(0,0,375,667),{title:'玩法速览',closable:false});
  assert(gradients.some(g=>JSON.stringify(g.stops)===JSON.stringify([[0,'#274a3b'],[1,'#15291f']])));
  assert(ctx.calls.some(c=>c[0]==='fill'&&c[1]==='#d2954c'));
  assert(ctx.calls.some(c=>c[0]==='fillText'&&c[1]==='玩法速览'));
});
test('web seat portraits and emoticons use measured portrait, 44px sticker and speech priority', () => {
  const ctx = recordingContext(), art = {width:128,height:128};
  assert.equal(portraitFor(390,844),42.9);
  assert.equal(portraitFor(390,844,true),34.32);
  drawEmote(ctx,{x:85,y:30},{image:art,label:'好耶'});
  assert(ctx.calls.some(c=>c[0]==='drawImage'&&c[1]===art&&c[4]===44&&c[5]===44));
  const seat=drawAvatar(ctx,rect(0,0,65,77),{image:art,portraitSize:42.9,label:'团子',active:true,
    bubble:'这句不同时显示',emote:art,emoteLabel:'催牌',count:4,due:2});
  assert.equal(seat.face.width,42.9);
  assert(!ctx.calls.some(c=>c[0]==='fillText'&&c[1]==='这句不同时显示'));
  assert(ctx.calls.some(c=>c[0]==='fillText'&&c[1]==='催牌'));
});
