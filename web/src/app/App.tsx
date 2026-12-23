import { Table } from '../features/table/Table';
import Panels from '../features/panels/Panels';
import { AnimatePresence, motion } from 'motion/react';
import { tableActions, useGame } from './store';
import { useShortcuts } from './lifecycle';
import { useInlinePanel } from './useInlinePanel';
import { useLobbyReference } from '../features/lobby/useLobbyReference';
import { Lobby } from '../features/lobby/Lobby';
import { useBots } from '../services/bots';
import { reconnect, leaveRoom } from '../services/rooms';
import { Button } from '../ui/Button';

function Notifications() {
  const toast = useGame((x) => x.toast);
  const link = useGame((x) => x.link);
  const room = useGame((x) => x.room);
  return (
    <>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[18dvh] flat:bottom-auto flat:top-[max(4px,env(safe-area-inset-top))] phone:bottom-[calc(min(23vw,12dvh,138px)*1.45+clamp(48px,7dvh,74px)-17px+env(safe-area-inset-bottom))] z-[65] grid justify-items-center desk:top-3 desk:bottom-auto"
      >
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="max-w-[90vw] rounded-full border border-gold/60 bg-ink px-5 py-2 text-center text-sm text-cream shadow-xl phone:py-0.5 phone:px-3 phone:text-xs"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {room && link !== 'open' && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-ink p-2 text-xs"
        >
          {link === 'offline' ? '连接已断开' : '正在重新连接…'}
          <Button size="compact" onClick={reconnect}>
            重连
          </Button>
          <Button size="compact" onClick={leaveRoom}>
            离开房间
          </Button>
        </div>
      )}
    </>
  );
}
export function App() {
  const reference = useLobbyReference();
  const first = useGame((x) => x.table && x.panels[0]?.kind);
  const action = useInlinePanel(
    first === 'finish' ? first : tableActions.find((kind) => first === kind),
  );
  const playing = useGame((x) => !!x.table);
  const panel = useGame((x) => x.panels.length > 0);
  const round = useGame((x) => x.round);
  useBots();
  useShortcuts();
  return (
    <>
      <main id="venue" className="h-dvh text-cream" data-presentation={playing ? 'play' : 'setup'}>
        {playing ? <Table key={round} action={action} /> : <Lobby reference={reference} />}
      </main>
      {panel && action !== 'finish' && <Panels inlineFirst={!!(reference || action)} />}
      <Notifications />
    </>
  );
}
