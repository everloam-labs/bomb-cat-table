import { useGame } from '../../app/store';
import { useInlinePanel } from '../../app/useInlinePanel';

export type ReferencePage = 'codex' | 'rules';

export function useLobbyReference() {
  const first = useGame((x) => !x.table && x.panels[0]?.kind);
  return useInlinePanel(first === 'codex' || first === 'rules' ? first : undefined);
}
