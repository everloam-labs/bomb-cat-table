import clsx from 'clsx';
import { useState } from 'react';
import { X } from 'lucide-react';
import { back, open, useGame } from '../../app/store';
import { rules } from '../../game/core';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';

import { CardDescription, CodexCards } from './CodexCards';
import { ReturnButton } from './PanelActions';
export function Codex() {
  const table = useGame((x) => !!x.table);
  const [type, choose] = useState<string>();
  return (
    <Sheet
      title={'卡牌图鉴 · 全 ' + rules.keys.length + ' 张手绘'}
      wide
      onClose={back}
      footer={
        <div className="grid w-full gap-2">
          {type && (
            <section
              aria-live="polite"
              aria-label="卡牌用法"
              className="relative max-h-[28dvh] overflow-auto overscroll-contain rounded-2xl border border-gold/40 bg-[#102920] py-2 pr-11 pl-3 text-sm leading-snug text-cream flat:max-h-[24dvh]"
            >
              <h3 className="text-base font-black text-gold">{rules.name(type)}</h3>
              <CardDescription type={type} compact />
              <Button
                size="circle"
                tone="plain"
                className="absolute top-1 right-1"
                aria-label="收起用法"
                onClick={() => choose(undefined)}
              >
                <X size={18} />
              </Button>
            </section>
          )}
          <ReturnButton>{table ? '返回牌桌' : '返回主页'}</ReturnButton>
        </div>
      }
    >
      <CodexCards reader={{ type, choose }} />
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
      <RuleBook />
    </Sheet>
  );
}

export function RuleBook({ inline = false }: { inline?: boolean }) {
  const heading = inline
    ? 'flex items-center gap-2 text-[20px] font-black text-gold before:h-5 before:w-1 before:rounded-full before:bg-gold'
    : 'text-gold';
  const subsection = clsx(heading, inline && 'mt-1 border-t border-cream/15 pt-3');
  return (
    <div className={clsx('grid gap-3', inline && '[&_strong]:text-mint')}>
      <h3 className={clsx(heading, !inline && 'text-lg')}>活到最后就赢了</h3>
      <p>
        每人起手 {rules.startingHandSize} 张牌，其中一张是「{rules.name('defuse')}
        」。轮到你时可以连续出牌，也可以直接摸牌。摸牌后结束一个回合。
      </p>
      <p>
        摸到「{rules.name('bomb')}」会自动消耗一张「{rules.name('defuse')}
        」，再由你秘密选择放回的位置。没有泻火就会出局。
      </p>
      <h3 className={subsection}>选牌与回应</h3>
      <p>点选手牌再按出牌，或向上甩出。长按、右键或按 I 查看牌面。需要指定目标时，点头像后确认。</p>
      <p>{rules.C.nope.note} 攻击会叠加回合，留意桌上的剩余次数。</p>
      <h3 className={subsection}>明牌</h3>
      <p>
        场上只剩两人时，双方随时可以各自选择明牌。全桌都能看到明牌者的手牌，包括之后拿到的牌，直到本局结束。赢家也可以等到结算时再展示剩余手牌。
      </p>
      <h3 className={subsection}>组合出牌</h3>
      {Object.entries(rules.combos).map(([key, combo]) => (
        <p key={key}>
          <strong>{combo.name}</strong> · {combo.hint}
        </p>
      ))}
      <p>同名牌可凑两张或三张。{rules.C.wild.note} 凑五种需要五个不同的牌名。</p>
    </div>
  );
}
