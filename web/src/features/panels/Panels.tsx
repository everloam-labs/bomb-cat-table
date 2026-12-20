import { useGame, type Panel } from '../../app/store';
import { Codex, Rules, Detail } from './Reference';
import { HandPanel, Memory, Order, Reclaim, Wanted, Reaction, Out } from './Choices';

function Content({ panel }: { panel: Panel }) {
  switch (panel.kind) {
    case 'codex':
      return <Codex />;
    case 'rules':
      return <Rules />;
    case 'detail':
      return <Detail type={panel.card!} />;
    case 'hand':
      return <HandPanel />;
    case 'memory':
      return <Memory />;
    case 'order':
      return <Order />;
    case 'wanted':
      return <Wanted />;
    case 'reclaim':
      return <Reclaim />;
    case 'reaction':
      return <Reaction />;
    case 'out':
      return <Out />;
  }
}
export default function Panels({ inlineFirst }: { inlineFirst: boolean }) {
  const panels = useGame((x) => x.panels);
  // Keep the underlying sheet mounted so its selection and scroll survive a drill-down.
  return panels.map((panel, i) =>
    inlineFirst && i === 0 ? null : <Content panel={panel} key={panel.kind + '-' + i} />,
  );
}
