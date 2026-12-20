import { useState } from 'react';
import { back, open, useGame } from '../../app/store';
import { meta, rules } from '../../game/core';
import { Button } from '../../ui/Button';
import { CardView, CardGrid, CardOption } from '../../ui/CardView';
import { Sheet } from '../../ui/Sheet';

import { ReturnButton } from './PanelActions';
export function Codex() {
  const [group, setGroup] = useState(meta.CODEX_GROUPS[0]);
  const table = useGame((x) => x.table);
  return (
    <Sheet
      title={'卡牌图鉴 · 全 ' + rules.keys.length + ' 张手绘'}
      wide
      onClose={back}
      footer={<ReturnButton>{table ? '返回牌桌' : '返回主页'}</ReturnButton>}
    >
      <p className="mb-3 text-[13px] font-semibold text-[#d5e9de] desk:text-base">
        全部手绘原画直接开放浏览，点任意一张放大查看牌面、台词与用法。
      </p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {meta.CODEX_GROUPS.map((g) => (
          <Button
            key={g.id}
            tone={group.id === g.id ? 'gold' : 'wood'}
            size="compact"
            onClick={() => setGroup(g)}
            aria-pressed={group.id === g.id}
          >
            {g.label} <small className="opacity-80">{g.types.length}</small>
          </Button>
        ))}
      </div>
      <CardGrid>
        {group.types.map((type) => (
          <CardOption
            type={type}
            key={type}
            caption={rules.C[type].hint}
            onClick={() => open('detail', { card: type })}
          />
        ))}
      </CardGrid>
    </Sheet>
  );
}
export function Detail({ type }: { type: string }) {
  const card = rules.C[type];
  return (
    <Sheet title={card.name} onClose={back} footer={<ReturnButton>返回</ReturnButton>}>
      <div className="mx-auto w-[min(53vw,30dvh)]">
        <CardView type={type} />
      </div>
      <p className="mt-5 text-center text-gold">“{meta.QUIPS[type]}”</p>
      <p className="my-3 text-center">{card.note}</p>
      <p className="text-center text-xs text-cream/75">{meta.deckCountSummary(type)}</p>
    </Sheet>
  );
}
export function Rules() {
  return (
    <Sheet
      title="玩法速览"
      onClose={back}
      footer={
        <>
          <Button onClick={() => open('codex')}>卡牌图鉴</Button>
          <ReturnButton>知道了</ReturnButton>
        </>
      }
    >
      <div className="grid gap-3">
        <h3 className="text-lg text-gold">活到最后就赢了</h3>
        <p>
          每人起手 {rules.startingHandSize} 张牌，其中一张是「{rules.name('defuse')}
          」。轮到你时可以连续出牌，也可以直接摸牌。摸牌后结束一个回合。
        </p>
        <p>
          摸到「{rules.name('bomb')}」会自动消耗一张「{rules.name('defuse')}
          」，再由你秘密选择放回的位置。没有泻火就会出局。
        </p>
        <h3 className="text-gold">选牌与回应</h3>
        <p>
          点选手牌再按出牌，或向上甩出。长按、右键或按 I 查看牌面。需要指定目标时，点头像后确认。
        </p>
        <p>{rules.C.nope.note} 攻击会叠加回合，留意桌上的剩余次数。</p>
        <h3 className="text-gold">组合出牌</h3>
        {Object.entries(rules.combos).map(([key, combo]) => (
          <p key={key}>
            <strong>{combo.name}</strong> · {combo.hint}
          </p>
        ))}
        <p>同名牌可凑两张或三张。{rules.C.wild.note} 凑五种需要五个不同的牌名。</p>
      </div>
    </Sheet>
  );
}
