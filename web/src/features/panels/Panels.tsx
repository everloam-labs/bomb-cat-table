import { useGame, type Panel } from '../../app/store';
import { Codex, Rules, Detail } from './Reference';
import { HandPanel, Memory, Order, Placement, Reclaim, Wanted, Reaction } from './Choices';
import { Results, TracePanel, HistoryPanel, Out } from './Results';

function Content({ panel }: { panel: Panel }) {
  switch (panel.kind) {
    case 'codex':
      return <Codex />;
    case 'rules':
      return <Rules />;
    case 'detail':
      return <Detail type={panel.card!} />;
    case 'history':
      return <HistoryPanel />;
    case 'hand':
      return <HandPanel />;
    case 'memory':
      return <Memory />;
    case 'order':
      return <Order />;
    case 'wanted':
      return <Wanted />;
    case 'placement':
      return <Placement value={panel.value} />;
    case 'reclaim':
      return <Reclaim />;
    case 'reaction':
      return <Reaction />;
    case 'finish':
      return <Results />;
    case 'out':
      return <Out />;
    case 'trace':
      return <TracePanel />;
  }
}
export default function Panels({ inlineFirst }: { inlineFirst: boolean }) {
  const panels = useGame((x) => x.panels);
  // Keep the underlying sheet mounted so its selection and scroll survive a drill-down.
  return panels.map((panel, i) =>
    inlineFirst && i === 0 ? null : <Content panel={panel} key={panel.kind + '-' + i} />,
  );
}
