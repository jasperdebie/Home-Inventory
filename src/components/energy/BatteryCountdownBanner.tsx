'use client';

import { useEffect, useState } from 'react';
import type { BatteryPendingAction } from '@/lib/energy/shared';

type Props = {
  action: BatteryPendingAction | null;
  dark?: boolean;
  onComplete?: () => void;
};

export function BatteryCountdownBanner({ action, dark = false, onComplete }: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!action) return;
    const targetMs = new Date(action.targetAt).getTime();
    let triggered = false;
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (!triggered && current >= targetMs + 1500) {
        triggered = true;
        onComplete?.();
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [action, onComplete]);

  if (!action) return null;

  const targetMs = new Date(action.targetAt).getTime();
  const remainingSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const progressPct = Math.min(100, Math.max(0, (remainingSec / action.totalSeconds) * 100));
  const isRelock = action.kind === 'relock';

  const boxClass = dark
    ? isRelock
      ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
      : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
    : isRelock
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-emerald-200 bg-emerald-50 text-emerald-900';

  const trackClass = dark ? 'bg-neutral-800' : 'bg-white/80';
  const barClass = isRelock ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <div className={`rounded-xl border px-4 py-3 ${boxClass}`}>
      <div className="flex items-center justify-between gap-3 text-sm font-medium">
        <span>
          {isRelock ? '🔒 ' : '🔓 '}
          {remainingSec > 0
            ? isRelock
              ? `Vergrendelt naar Piek-reserve (0 W) over ${remainingSec}s`
              : `Ontgrendelt naar 800 W over ${remainingSec}s`
            : isRelock
              ? 'Bezig met vergrendelen naar Piek-reserve…'
              : 'Bezig met ontgrendelen naar 800 W…'}
        </span>
        <span className="font-bold tabular-nums">{remainingSec}s</span>
      </div>
      <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${trackClass}`}>
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${barClass}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
