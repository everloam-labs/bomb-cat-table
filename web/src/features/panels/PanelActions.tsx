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
}: {
  children: ReactNode;
  onConfirm: () => void;
}) {
  return (
    <>
      <ReturnButton tone="wood">取消</ReturnButton>
      <Button tone="gold" onClick={onConfirm}>
        {children}
      </Button>
    </>
  );
}
