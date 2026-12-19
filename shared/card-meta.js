/* Shared presentation metadata; the engine remains the only rules/roster source. */
(function (root, make) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = make(require('../dist/engine.js'));
  } else {
    root.MiaoCardMeta = make(root.NightMarket);
  }
})(typeof globalThis === 'undefined' ? this : globalThis, function (engine) {
  'use strict';

  function cardKind(type) {
    if (type === 'bomb' || type === 'defuse') return type;
    return type === 'wild' || engine.cats.includes(type) ? 'cat' : 'action';
  }

  // These stock colors match the approved Web stock, not the ink in the art.
  const cat = Object.freeze({
    stockHi: '#ffffff', faceStock: '#fdfcf9', stockLow: '#f1eee6',
    stockBorder: '#d7cdb9', artMat: '#fbfaf5', artKeyline: '#51402324',
    laminate: '#ffffffcf', cutEdge: '#b7a688', cardShadow: '#12201977', cutDepth: 2
  });
  const CARD_STOCKS = Object.freeze({
    cat,
    action: Object.freeze({
      ...cat, stockHi: '#fff6da', faceStock: '#fff0c4', stockLow: '#f4df9e',
      stockBorder: '#dec58e', artMat: '#f9e8b5', cutEdge: '#ae8d51'
    }),
    bomb: Object.freeze({
      ...cat, stockHi: '#434144', faceStock: '#242427', stockLow: '#1e1c20',
      stockBorder: '#797373', artMat: '#39383c', artKeyline: '#b5aaa34d',
      laminate: '#b0a3a06e', cutEdge: '#615354'
    }),
    defuse: Object.freeze({
      ...cat, stockHi: '#d4f1d8', faceStock: '#abdcbc', stockLow: '#89ba9a',
      stockBorder: '#79ab8b', artMat: '#c3e4c6', artKeyline: '#173c2e46',
      laminate: '#efffed9e', cutEdge: '#52755e'
    })
  });

  // Per-card editorial exceptions: order and flavor mirror the Web compendium.
  // They are not the roster. New functional cards default to control and new
  // cats to cats; the engine supplies the entire card list.
  const editorial = {
    bomb: ['core', '嘴上说不要，火都撩起来了。'],
    defuse: ['core', '忍着点，我正攒最后一滴。'],
    nope: ['core', '鱼可以留下，嘴拿开。'],
    attack: ['attack', '别客气，这两回合全算你的。'],
    target: ['attack', '别装无辜，说的就是你。'],
    catomic: ['attack', '全桌炸弹上顶，刺激才刚开始。'],
    skip: ['attack', '这轮先溜，雷留给有缘猫。'],
    reverse: ['attack', '风水轮流转，换边接着炸。'],
    future: [null, '先瞄一眼，心里好有数。'],
    alter: [null, '命运这东西，手快就能改。'],
    shuffle: [null, '算那么清楚干嘛？重洗！'],
    bottom: [null, '上面太烫手，我从底下摸。'],
    swap_tb: [null, '顶底对调，刚才记住的全作废。'],
    favor: [null, '交一张出来，大家还是好猫。'],
    swap_hand: [null, '你的好牌挺香，现在归我了。'],
    wild: [null, '缺哪只猫？我都能顶上。'],
    fish: [null, '抬棺进场，凑对子就开抢。'],
    leaf: [null, '交租交租，凑齐两张动手。'],
    soda: [null, '断尾也能打，成对最解气。'],
    ramen: [null, '九条命不怕凑，三张直接点名。'],
    moon: [null, '吞月不声张，专门背地攒组合。']
  };
  const owns = (record, key) => Object.prototype.hasOwnProperty.call(record, key);
  const groups = { core: [], attack: [], control: [], cats: [] };
  const ordered = Object.keys(editorial).filter(type => engine.keys.includes(type));
  const QUIPS = {};
  for (const type of [...ordered, ...engine.keys.filter(type => !owns(editorial, type))]) {
    const [section, quip] = owns(editorial, type) ? editorial[type] : [null, engine.C[type].hint];
    groups[section || (cardKind(type) === 'cat' ? 'cats' : 'control')].push(type);
    QUIPS[type] = quip;
  }
  Object.freeze(QUIPS);
  const group = (id, label, types) => Object.freeze({ id, label, types: Object.freeze(types) });
  const CODEX_GROUPS = Object.freeze([
    group('all', '全部', [...engine.keys]),
    group('core', '生死核心', groups.core),
    group('attack', '攻防施压', groups.attack),
    group('control', '控牌变局', groups.control),
    group('cats', '夜市猫团', groups.cats)
  ]);

  function deckCountSummary(type, rules = engine) {
    if (!owns(rules.C, type)) return '';
    const counts = Array.from({ length: 7 }, (_, i) => rules.count(type, i + 2));
    const lo = Math.min(...counts);
    const hi = Math.max(...counts);
    return '4 人局 ×' + counts[2] + ' · 2–8 人局 ' + (lo === hi ? lo : lo + '–' + hi) + ' 张';
  }

  return Object.freeze({ cardKind, CARD_STOCKS, CODEX_GROUPS, QUIPS, deckCountSummary });
});
