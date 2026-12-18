import type { Lang } from '@/types';

/**
 * Hicri ay uzunlukları. 2027 sonuna kadar Diyanet İşleri Başkanlığı'nın dinî günler listesinden
 * (vakithesaplama.diyanet.gov.tr, 2026 ve 2027). Sonrası yeni ayın doğuşundan hesaplanmış tahmindir:
 * kavuşum 12.00'den (UTC) önceyse ay ertesi gün, sonraysa iki gün sonra başlar. Bu kural listedeki
 * 26 ayın hepsinde tutar. Diyanet yeni yılın listesini yayımlayınca uzunluklar ve
 * OFFICIAL_UNTIL güncellenir.
 */
export const HIJRI_FIRST = { year: 1447, month: 7, date: [2025, 12, 21] as const };
export const HIJRI_OFFICIAL_UNTIL = [2027, 12, 31] as const;
/** Her rakam bir ay: 0 → 30 gün, 9 → 29 gün. */
export const HIJRI_LENGTHS =
  // 1447, Recep'ten başlayarak
  '009909' +
  // 1448
  '909090009090' +
  // 1449 (ilk yedi ay resmî)
  '9909090' + '09009' +
  // 1450 ve sonrası tahmin
  '0990909090009099090909009090909090909009090909';

export const HIJRI_MONTHS: Record<Lang, readonly string[]> = {
  tr: ['Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülahir', 'Cemaziyelevvel', 'Cemaziyelahir', 'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'],
  en: ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Thani', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'],
  de: ['Muharram', 'Safar', 'Rabi al-awwal', 'Rabi ath-thani', 'Dschumada al-ula', 'Dschumada ath-thani', 'Radschab', 'Schaban', 'Ramadan', 'Schawwal', 'Dhul-Qada', 'Dhul-Hiddscha']
};

export type HolyDayId =
  | 'threeMonths'
  | 'regaip'
  | 'miraj'
  | 'berat'
  | 'ramadan'
  | 'qadr'
  | 'arefeFitr'
  | 'eidFitr'
  | 'arefeAdha'
  | 'eidAdha'
  | 'newYear'
  | 'ashura'
  | 'mawlid';

interface HolyDayText {
  name: string;
  /** "{n} gün kaldı" cümlesi; ekler ada göre değiştiği için hazır yazılır. */
  left: string;
}

export const HOLY_DAYS: Record<Lang, Record<HolyDayId, HolyDayText>> = {
  tr: {
    threeMonths: { name: 'Üç ayların başlangıcı', left: 'Üç aylara {n} gün' },
    regaip: { name: 'Regaip Kandili', left: 'Regaip Kandili’ne {n} gün' },
    miraj: { name: 'Miraç Kandili', left: 'Miraç Kandili’ne {n} gün' },
    berat: { name: 'Berat Kandili', left: 'Berat Kandili’ne {n} gün' },
    ramadan: { name: 'Ramazan başlangıcı', left: 'Ramazan’a {n} gün' },
    qadr: { name: 'Kadir Gecesi', left: 'Kadir Gecesi’ne {n} gün' },
    arefeFitr: { name: 'Arefe', left: 'Arefeye {n} gün' },
    eidFitr: { name: 'Ramazan Bayramı', left: 'Ramazan Bayramı’na {n} gün' },
    arefeAdha: { name: 'Arefe', left: 'Arefeye {n} gün' },
    eidAdha: { name: 'Kurban Bayramı', left: 'Kurban Bayramı’na {n} gün' },
    newYear: { name: 'Hicri yılbaşı', left: 'Hicri yılbaşına {n} gün' },
    ashura: { name: 'Aşure Günü', left: 'Aşure Günü’ne {n} gün' },
    mawlid: { name: 'Mevlid Kandili', left: 'Mevlid Kandili’ne {n} gün' }
  },
  en: {
    threeMonths: { name: 'Start of the three months', left: '{n} days to the three months' },
    regaip: { name: 'Laylat al-Raghaib', left: '{n} days to Laylat al-Raghaib' },
    miraj: { name: 'Isra and Miraj', left: '{n} days to Isra and Miraj' },
    berat: { name: 'Laylat al-Bara’ah', left: '{n} days to Laylat al-Bara’ah' },
    ramadan: { name: 'Start of Ramadan', left: '{n} days to Ramadan' },
    qadr: { name: 'Laylat al-Qadr', left: '{n} days to Laylat al-Qadr' },
    arefeFitr: { name: 'Eve of Eid', left: '{n} days to the eve of Eid' },
    eidFitr: { name: 'Eid al-Fitr', left: '{n} days to Eid al-Fitr' },
    arefeAdha: { name: 'Day of Arafah', left: '{n} days to the Day of Arafah' },
    eidAdha: { name: 'Eid al-Adha', left: '{n} days to Eid al-Adha' },
    newYear: { name: 'Hijri New Year', left: '{n} days to the Hijri New Year' },
    ashura: { name: 'Day of Ashura', left: '{n} days to the Day of Ashura' },
    mawlid: { name: 'Mawlid an-Nabi', left: '{n} days to Mawlid an-Nabi' }
  },
  de: {
    threeMonths: { name: 'Beginn der drei Monate', left: 'Drei Monate in {n} Tagen' },
    regaip: { name: 'Raghaib-Nacht', left: 'Raghaib-Nacht in {n} Tagen' },
    miraj: { name: 'Miradsch-Nacht', left: 'Miradsch-Nacht in {n} Tagen' },
    berat: { name: 'Barat-Nacht', left: 'Barat-Nacht in {n} Tagen' },
    ramadan: { name: 'Beginn des Ramadan', left: 'Ramadan in {n} Tagen' },
    qadr: { name: 'Lailat al-Qadr', left: 'Lailat al-Qadr in {n} Tagen' },
    arefeFitr: { name: 'Vortag des Festes', left: 'Vortag des Festes in {n} Tagen' },
    eidFitr: { name: 'Ramadanfest', left: 'Ramadanfest in {n} Tagen' },
    arefeAdha: { name: 'Arafat-Tag', left: 'Arafat-Tag in {n} Tagen' },
    eidAdha: { name: 'Opferfest', left: 'Opferfest in {n} Tagen' },
    newYear: { name: 'Hidschri-Neujahr', left: 'Hidschri-Neujahr in {n} Tagen' },
    ashura: { name: 'Aschura-Tag', left: 'Aschura-Tag in {n} Tagen' },
    mawlid: { name: 'Mawlid an-Nabi', left: 'Mawlid an-Nabi in {n} Tagen' }
  }
};

/** Ad yerine fiille söylenen günler: "Yarın Ramazan başlıyor". Diğerleri "Yarın Berat Kandili" olur. */
export const BEGINNINGS: Record<Lang, Partial<Record<HolyDayId, { today: string; tomorrow: string }>>> = {
  tr: {
    threeMonths: { today: 'Üç aylar bugün başladı', tomorrow: 'Üç aylar yarın başlıyor' },
    ramadan: { today: 'Ramazan bugün başladı', tomorrow: 'Ramazan yarın başlıyor' }
  },
  en: {
    threeMonths: { today: 'The three months begin today', tomorrow: 'The three months begin tomorrow' },
    ramadan: { today: 'Ramadan begins today', tomorrow: 'Ramadan begins tomorrow' }
  },
  de: {
    threeMonths: { today: 'Heute beginnen die drei Monate', tomorrow: 'Morgen beginnen die drei Monate' },
    ramadan: { today: 'Heute beginnt der Ramadan', tomorrow: 'Morgen beginnt der Ramadan' }
  }
};

/** Bir güne tekil cümle gerekir: "in 1 Tag", "1 day to". Türkçede ek değişmez. */
export const ONE_DAY: Record<Lang, [from: string, to: string]> = {
  tr: ['1 gün', '1 gün'],
  en: ['1 days', '1 day'],
  de: ['1 Tagen', '1 Tag']
};
