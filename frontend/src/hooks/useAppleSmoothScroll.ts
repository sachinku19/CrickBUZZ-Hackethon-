import { useEffect } from 'react';

function findScrollableAncestor(el: EventTarget | null): HTMLElement | null {
  let node = el instanceof HTMLElement ? el : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Provides Apple-like damped inertial wheel scrolling for discrete mouse wheels
 * while preserving native 120Hz trackpad/touch momentum and inner scroll containers.
 */
export function useAppleSmoothScroll() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let rafId: number | null = null;
    let lastTime = 0;

    const getMaxScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const tick = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;

      // Frame-rate-independent exponential easing (Apple-style silky deceleration)
      const factor = 1 - Math.exp(-13 * dt);
      const diff = targetY - currentY;

      if (Math.abs(diff) < 0.45) {
        currentY = targetY;
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
        rafId = null;
        lastTime = 0;
        return;
      }

      currentY += diff * factor;
      window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
      rafId = window.requestAnimationFrame(tick);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

      // Respect native trackpad micro-gestures so macOS/precision touchpads keep native physics.
      const isTrackpadMicroGesture = e.deltaMode === 0 && Math.abs(e.deltaY) < 18 && !Number.isInteger(e.deltaY);
      if (isTrackpadMicroGesture) return;

      const scrollable = findScrollableAncestor(e.target);
      if (scrollable) {
        const atTop = scrollable.scrollTop <= 0 && e.deltaY < 0;
        const atBottom =
          scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 && e.deltaY > 0;
        if (!atTop && !atBottom) return;
      }

      e.preventDefault();

      // Normalize delta across pixel / line / page modes
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 34;
      else if (e.deltaMode === 2) delta *= window.innerHeight * 0.85;

      if (rafId === null) {
        currentY = window.scrollY;
        targetY = currentY;
      }

      targetY = Math.max(0, Math.min(getMaxScroll(), targetY + delta));

      if (rafId === null) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onNativeScroll = () => {
      if (rafId === null) {
        currentY = window.scrollY;
        targetY = currentY;
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onNativeScroll, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onNativeScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);
}
