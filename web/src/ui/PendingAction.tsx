import { rules } from '../game/core';
import type { State } from '../game/types';

// A veto changes the latest event, but the original action still owns the target.
export function PendingAction({
  state,
  showStatus = false,
}: {
  state: State;
  showStatus?: boolean;
}) {
  const { pending: q, p } = state;
  if (!q?.title) return null;
  const target = q.target == null ? undefined : p[q.target]?.name;
  const favor = q.key === 'favor' && target != null;
  let status = '尚未生效';
  if (q.negated) status = '已被否决，反否决可恢复';
  else if (q.chain?.length) status = '已恢复，可再次否决';
  else if (favor) status = q.target === 0 ? '生效后由你选牌' : '你无需交牌';
  return (
    <>
      <bdi className="font-bold text-cream">{p[q.source].name}</bdi>
      {target && (
        <>
          {favor ? '向' : '对'}
          <bdi className="mx-1 inline-block rounded-md bg-gold px-1.5 font-extrabold text-ink">
            {target}
          </bdi>
        </>
      )}
      {favor ? q.title + ' 1 张牌' : '打出「' + q.title + '」'}
      {q.key === 'triple' && q.wanted && '，要「' + rules.name(q.wanted) + '」'}
      {showStatus && <span className="whitespace-nowrap"> · {status}</span>}
    </>
  );
}
