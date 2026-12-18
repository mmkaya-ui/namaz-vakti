import type { CSSProperties } from 'react';

/**
 * Kullanıcının seçtiği yazı boyutunu, yan yana duran sütunlar taşmasın diye ekran genişliğiyle
 * sınırlar. Uygulama en çok 448 px genişliğe yayıldığı için geniş ekranda aynı oranda durur.
 */
export function capFont(style: CSSProperties, vw: number): CSSProperties {
  return { ...style, fontSize: `min(${style.fontSize}, ${vw}vw, ${(vw * 4.48).toFixed(1)}px)` };
}
