import { useMemo, useRef, type RefObject, type TouchEvent } from 'react';

/** Bundan kısa kaydırmalar sayılmaz. */
const MIN_DISTANCE = 56;
/** Ekranın kenarından başlayan kaydırma telefonun kendi geri hareketidir. */
const EDGE = 24;

/**
 * Yana kaydırma. Yazı parmağı izler; yeterince çekilip bırakılınca [onLeft] veya [onRight] çağrılır.
 * Yukarı aşağı kaydırma ve iki parmak hareketi buna karışmaz.
 */
export function useSwipe(
  content: RefObject<HTMLElement>,
  { onLeft, onRight }: { onLeft: () => void; onRight: () => void }
) {
  const latest = useRef({ onLeft, onRight });
  latest.current = { onLeft, onRight };

  return useMemo(() => {
    let start: { x: number; y: number } | null = null;
    let sideways = false;
    let dx = 0;

    const move = (px: number, animate: boolean) => {
      const el = content.current;
      if (!el) return;
      el.style.transition = animate ? 'transform 160ms ease-out' : 'none';
      el.style.transform = px === 0 ? '' : `translateX(${px}px)`;
    };
    const cancel = () => {
      if (sideways) move(0, true);
      start = null;
      sideways = false;
      dx = 0;
    };

    return {
      onTouchStart: (e: TouchEvent) => {
        cancel();
        const { clientX: x, clientY: y } = e.touches[0];
        if (e.touches.length === 1 && x >= EDGE && x <= window.innerWidth - EDGE) start = { x, y };
      },
      onTouchMove: (e: TouchEvent) => {
        if (!start) return;
        if (e.touches.length !== 1) return cancel();
        dx = e.touches[0].clientX - start.x;
        const dy = Math.abs(e.touches[0].clientY - start.y);
        if (!sideways) {
          if (Math.max(Math.abs(dx), dy) < 10) return;
          if (Math.abs(dx) < dy * 1.5) return cancel();
          sideways = true;
        }
        move(dx * 0.6, false);
      },
      onTouchEnd: () => {
        const distance = sideways ? dx : 0;
        cancel();
        if (distance <= -MIN_DISTANCE) latest.current.onLeft();
        else if (distance >= MIN_DISTANCE) latest.current.onRight();
      },
      onTouchCancel: cancel
    };
  }, [content]);
}
