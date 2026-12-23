import { ReturnButton } from './PanelActions';
import { HandCards } from '../table/CardChoices';
import { TopCards } from '../table/TopCards';
import { RevealCard, useRevealedCount } from '../table/RevealCard';
import { back, dismiss, useGame, useTable } from '../../app/store';
import { requestTypes, hintFor } from '../../game/presentation';
import { confirmOrder, chooseWanted } from '../../game/selection';
import { ReclaimCards, useReclaim } from '../table/ReclaimCards';
import { rules } from '../../game/core';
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
        {s.p[0].publicHand
          ? '手牌已公开，只有你能看到选中了哪些牌。'
          : canChoose
            ? '选好后回到牌桌出牌，仅你自己能看到'
            : '仅你自己能看到手牌'}
      </p>
      <HandCards />
    </Sheet>
  );
}
export function Memory() {
  const { s } = useTable();
  const revealed = useRevealedCount(s.p[0].known.length);
  return (
    <Sheet title="已知牌顶" onClose={back} footer={<ReturnButton>知道了</ReturnButton>}>
      <p>从左到右，第一张是接下来要摸的牌。仅你可见。</p>
      <div data-peek="">
        <CardGrid>
          {s.p[0].known.map((card, i) => (
            <CardOption key={card.id} type={card.type} caption={'第 ' + (i + 1) + ' 张'}>
              <RevealCard revealed={revealed} type={card.type} index={i} inPlace />
            </CardOption>
          ))}
        </CardGrid>
      </div>
    </Sheet>
  );
}

export function Order() {
  return (
    <Sheet
      title="重排牌顶"
      onClose={back}
      footer={
        <Button tone="mint" onClick={confirmOrder}>
          确认顺序
        </Button>
      }
    >
      <p>从左到右，第一张是牌顶。拖动卡牌或使用箭头调整。</p>
      <TopCards mode="order" />
    </Sheet>
  );
}

export function Wanted() {
  return (
    <Sheet title="选择要索取的牌名" wide onClose={back}>
      <CardGrid>
        {requestTypes.map((type) => (
          <CardOption key={type} type={type} onClick={() => chooseWanted(type)} />
        ))}
      </CardGrid>
    </Sheet>
  );
}
export function Reclaim() {
  const { cards, card, confirm } = useReclaim();
  return (
    <Sheet
      title="弃牌堆选一张"
      wide
      onClose={back}
      footer={
        <Button tone="mint" disabled={!card} onClick={confirm}>
          确认取回
        </Button>
      }
    >
      <ReclaimCards />
      <p aria-live="polite" className="mt-2 text-center text-balance flat:mt-0">
        {card ? (
          <>
            <strong className="text-gold">{rules.name(card.type)}</strong> ·{' '}
            {rules.C[card.type].hint}
          </>
        ) : cards.length > 1 ? (
          '左右滑动浏览，长按拖动选牌'
        ) : (
          '点选卡牌，确认后取回'
        )}
      </p>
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

export function Out() {
  return (
    <Sheet
      title="你出局了"
      onClose={back}
      footer={
        <Button tone="mint" onClick={dismiss}>
          继续观战
        </Button>
      }
    >
      <p>没有泻火可以化解炸弹。可以继续查看其他玩家的行动和最终排名。</p>
    </Sheet>
  );
}
