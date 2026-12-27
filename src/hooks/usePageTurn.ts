import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject, type TouchEvent } from 'react';
import { flushSync } from 'react-dom';

/** 1: sonraki sayfa, -1: önceki sayfa */
export type PageStep = 1 | -1;

/** Yan yana duran sayfaların arasındaki boşluk (px). */
export const PAGE_GAP = 16;
/** Bundan kısa kaydırmalar sayılmaz. */
const MIN_DISTANCE = 56;
/** Ekranın kenarından başlayan kaydırma telefonun kendi geri hareketidir. */
const EDGE = 24;
const TURN_MS = 380;
/** Animasyonun bittiği haberi hiç gelmezse (ör. ekran gizlendi) çevirme yine de tamamlanır. */
const GIVE_UP_MS = 1200;

/**
 * Sayfa çevirme. [track] önceki, şimdiki ve sonraki sayfayı yan yana taşır ve parmağı izler. Yeterince
 * çekilip bırakılınca hareket aynı yönde tamamlanır, [turn] ancak ondan sonra çağrılır; [page] değişince
 * şerit yeni sayfa ortada olacak şekilde yerine alınır. Yetmezse sayfa geri döner.
 * Yukarı aşağı kaydırma ve iki parmak hareketi buna karışmaz.
 */
export function usePageTurn(track: RefObject<HTMLElement>, page: number, turn: (step: PageStep) => void) {
  const latest = useRef(turn);
  latest.current = turn;

  const pager = useMemo(() => {
    let start: { x: number; y: number } | null = null;
    let sideways = false;
    let dx = 0;
    let pending: { step: PageStep; stop: () => void } | null = null;

    const move = (to: string, animate: boolean) => {
      const el = track.current;
      if (!el) return;
      el.style.transition = animate ? `transform ${TURN_MS}ms cubic-bezier(0.33, 0.6, 0.35, 1)` : 'none';
      el.style.transform = to && `translateX(${to})`;
    };
    const drop = () => {
      start = null;
      sideways = false;
      dx = 0;
    };
    const cancel = () => {
      if (sideways) move('', true);
      drop();
    };
    /** Süren çevirmeyi hemen bitirir. */
    const finish = () => {
      if (!pending) return;
      const { step, stop } = pending;
      stop();
      pending = null;
      flushSync(() => latest.current(step));
    };
    const slide = (step: PageStep) => {
      drop();
      move(step === 1 ? `calc(-100% - ${PAGE_GAP}px)` : `calc(100% + ${PAGE_GAP}px)`, true);
      // Süreyi saymak yetmez: telefon takılırsa animasyon geç başlar ve yarıda kesilirdi.
      const el = track.current;
      const onEnd = (e: TransitionEvent) => {
        if (e.target === el) finish();
      };
      el?.addEventListener('transitionend', onEnd);
      const timer = window.setTimeout(finish, GIVE_UP_MS);
      pending = {
        step,
        stop: () => {
          window.clearTimeout(timer);
          el?.removeEventListener('transitionend', onEnd);
        }
      };
    };
    /**
     * Düğmeyle çevirme. Cihazda "hareketi azalt" açıksa sayfa kaymadan değişir. Kaydırmada hareketi
     * parmak başlattığı için tamamlanışı her zaman gösterilir; yoksa sayfanın döndüğü anlaşılmaz.
     */
    const go = (step: PageStep) => {
      finish();
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) latest.current(step);
      else slide(step);
    };
    const reset = () => {
      pending?.stop();
      pending = null;
      drop();
      move('', false);
    };

    return {
      go,
      reset,
      handlers: {
        onTouchStart: (e: TouchEvent) => {
          finish();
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
          move(`${dx}px`, false);
        },
        onTouchEnd: () => {
          if (sideways && Math.abs(dx) >= MIN_DISTANCE) slide(dx < 0 ? 1 : -1);
          else cancel();
        },
        onTouchCancel: cancel
      }
    };
  }, [track]);

  useLayoutEffect(() => pager.reset(), [pager, page]);
  useEffect(() => () => pager.reset(), [pager]);

  return pager;
}
