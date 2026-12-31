import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tracks the horizontal position and width of the active tab element for smooth sliding indicators.
 */
export function useSlidingTabIndicator<K extends string>(activeKey: K, refreshDeps: unknown[] = []) {
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const measure = useCallback(() => {
    const el = itemRefs.current[activeKey];
    if (!el || el.offsetWidth === 0) return;
    setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
  }, [activeKey]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...refreshDeps]);

  const setItemRef = useCallback(
    (key: K) => (el: HTMLElement | null) => {
      itemRefs.current[key] = el;
    },
    [],
  );

  return { indicator, setItemRef };
}
