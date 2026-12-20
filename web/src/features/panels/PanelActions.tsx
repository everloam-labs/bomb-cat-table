import type { ReactNode } from 'react';
import { back } from '../../app/store';
import { Button } from '../../ui/Button';

export function ReturnButton({
  children,
  tone = 'mint',
}: {
  children: ReactNode;
  tone?: 'wood' | 'mint';
}) {
  return (
    <Button tone={tone} onClick={back}>
      {children}
    </Button>
  );
}

export function ConfirmActions({
  children,
  onConfirm,
  onCancel,
}: {
  children: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-2 pb-2 [&>button]:flex-1">
      <Button onClick={onCancel}>取消</Button>
      <Button tone="gold" onClick={onConfirm}>
        {children}
      </Button>
    </div>
  );
}
