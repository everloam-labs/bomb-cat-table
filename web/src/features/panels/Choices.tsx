import { ReturnButton } from './PanelActions';
import { useState } from 'react';
import { Reorder } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { back, patch, open, useGame, useTable, updatePanel } from '../../app/store';
import { handOf, rules } from '../../game/core';
import { discardChoices, requestTypes, hintFor } from '../../game/presentation';
import { pick } from '../../game/selection';
import { submit } from '../../game/round';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/Button';
import { CardGrid, CardOption, CardView } from '../../ui/CardView';
import { PendingAction } from '../../ui/PendingAction';

export function HandPanel() {
  const table = useTable(),
    { s } = table;
  const selected = useGame((x) => x.choice.ids);
  const canChoose = table.humanAction() && ['turn', 'favor'].includes(s.phase);
  return (
    <Sheet
      title={'我的手牌 · ' + s.p[0].h.length + ' 张'}
      wide
      onClose={back}
      footer={
        <ReturnButton>
          回到牌桌{selected.length > 0 ? ' · 已选 ' + selected.length + ' 张' : ''}
        </ReturnButton>
      }
    >
      <p className="mb-2">
        {canChoose ? '选好后回到牌桌出牌，仅你自己能看到' : '点任意一张牌，查看大图和玩法'}
      </p>
      <CardGrid>
        {handOf(s).map((c) => (
          <CardOption
            key={c.id}
            type={c.type}
            selected={selected.includes(c.id)}
            onClick={() => (canChoose ? pick(c) : open('detail', { card: c.type }))}
          />
        ))}
      </CardGrid>
    </Sheet>
  );
}
export function Memory() {
  const { s } = useTable();
  return (
    <Sheet title="已知牌顶" onClose={back} footer={<ReturnButton>知道了</ReturnButton>}>
      <p>从左到右，第一张是接下来要摸的牌。仅你可见。</p>
      <CardGrid>
        {s.p[0].known.map((card, i) => (
          <CardOption
            key={card.id}
            type={card.type}
            caption={'第 ' + (i + 1) + ' 张'}
            onClick={() => open('detail', { card: card.type })}
          />
        ))}
      </CardGrid>
    </Sheet>
  );
}

export function Order() {
  const { s } = useTable();
  const [cards, setCards] = useState(() => s.pending?.top ?? []);
  function set(next: typeof cards) {
    setCards(next);
    updatePanel({ order: next.map((c) => c.id) });
  }
  function shift(index: number, step: number) {
    const next = cards.slice();
    next.splice(index + step, 0, ...next.splice(index, 1));
    set(next);
  }
  return (
    <Sheet
      title="重排牌顶"
      onClose={back}
      footer={
        <Button
          tone="mint"
          onClick={() => submit({ action: 'reorder', order: cards.map((c) => c.id) })}
        >
          确认顺序
        </Button>
      }
    >
      <p>从左到右，第一张是牌顶。拖动卡牌或使用箭头调整。</p>
      <Reorder.Group axis="x" values={cards} onReorder={set} className="mt-3 flex gap-2">
        {cards.map((c, i) => (
          <Reorder.Item value={c} key={c.id} className="relative min-w-0 flex-1 touch-none">
            <CardView type={c.type} />
            <div className="mt-3 flex justify-center gap-1">
              <Button
                size="compact"
                className="px-1.5!"
                disabled={!i}
                aria-label={rules.name(c.type) + ' 左移'}
                onClick={() => shift(i, -1)}
              >
                <ChevronLeft size={18} />
              </Button>
              <Button
                size="compact"
                className="px-1.5!"
                disabled={i === cards.length - 1}
                aria-label={rules.name(c.type) + ' 右移'}
                onClick={() => shift(i, 1)}
              >
                <ChevronRight size={18} />
              </Button>
            </div>
          </Reorder.Item>
        ))}
      </Reorder.Group>
    </Sheet>
  );
}

export function Placement({ value }: { value?: number }) {
  const { s } = useTable();
  const max = s.deck.length;
  const at = value ?? Math.floor(max / 2);
  const set = (value: number) => updatePanel({ value });
  return (
    <Sheet
      title="把炸弹藏回牌库"
      onClose={back}
      footer={
        <Button tone="mint" onClick={() => submit({ action: 'hide', at })}>
          确认位置 · 第 {at + 1} 张
        </Button>
      }
    >
      <div className="grid gap-4 text-center">
        <div className="mx-auto w-24">
          <CardView type="bomb" />
        </div>
        <p>从牌顶数第 {at + 1} 张 · 只有你知道位置</p>
        <input
          type="range"
          aria-label="藏雷位置"
          min={1}
          max={max + 1}
          value={at + 1}
          onChange={(e) => set(+e.target.value - 1)}
          className="w-full"
        />
        <div className="flex justify-between gap-2">
          <Button size="compact" onClick={() => set(0)}>
            牌顶
          </Button>
          <Button size="compact" onClick={() => set(Math.floor(Math.random() * (max + 1)))}>
            随机
          </Button>
          <Button size="compact" onClick={() => set(max)}>
            牌底
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
export function Wanted() {
  return (
    <Sheet title="选择要索取的牌名" wide onClose={back}>
      <CardGrid>
        {requestTypes.map((type) => (
          <CardOption
            key={type}
            type={type}
            onClick={() => {
              patch(({ choice }) => ({ choice: { ...choice, wanted: type } }));
              back();
            }}
          />
        ))}
      </CardGrid>
    </Sheet>
  );
}
export function Reclaim() {
  const table = useTable();
  const [id, set] = useState<number>();
  return (
    <Sheet
      title="弃牌堆选一张"
      wide
      onClose={back}
      footer={
        <Button
          tone="mint"
          disabled={!id}
          onClick={() => id && submit({ action: 'reclaim', discardId: id })}
        >
          确认取回
        </Button>
      }
    >
      <p className="mb-2">只可取回此前的弃牌。确认后拿回手牌，继续你的回合。</p>
      <CardGrid>
        {discardChoices(table).map((c) => (
          <CardOption
            key={c.id}
            type={c.type}
            caption={c.count > 1 ? c.count + ' 张' : undefined}
            onClick={() => set(c.id)}
            selected={c.id === id}
          />
        ))}
      </CardGrid>
    </Sheet>
  );
}
export function Reaction() {
  const { s } = useTable(),
    q = s.pending;
  return (
    <Sheet
      title="等待回应"
      onClose={back}
      footer={<ReturnButton tone="wood">返回牌桌</ReturnButton>}
    >
      {q?.title && (
        <p>
          <PendingAction state={s} />。
          {q.negated ? '已被否决，再出否决可恢复效果。' : '出否决可拦下本次行动。'}
        </p>
      )}
      <p className="mt-3 text-gold">{q?.key && hintFor(q.key)}</p>
      {s.face && (
        <CardGrid>
          {s.face.faces.map((type, i) => (
            <CardView type={type} key={i} />
          ))}
        </CardGrid>
      )}
    </Sheet>
  );
}
