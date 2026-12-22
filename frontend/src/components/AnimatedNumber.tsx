import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  resetKey?: string | number;
}

/**
 * Smoothly interpolates numeric score/stat changes using requestAnimationFrame
 * with an Apple-style cubic-out curve while jumping cleanly on resets/switches.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  durationMs = 220,
  resetKey,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentRef = useRef<number>(value);
  const lastResetRef = useRef<string | number | undefined>(resetKey);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resetChanged = lastResetRef.current !== resetKey;
    if (resetChanged) {
      lastResetRef.current = resetKey;
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = currentRef.current;
    const to = value;
    if (from === to) return;

    // Snap immediately on large downward jumps (e.g. demo loop reset or innings switch)
    if (reducedMotion || (to < from && from - to > 25) || Math.abs(to - from) > 120) {
      currentRef.current = to;
      setDisplayValue(to);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for silky deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * eased;
      currentRef.current = next;
      setDisplayValue(next);

      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayValue(to);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs, resetKey]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : String(Math.round(displayValue));

  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatted}</span>;
}
