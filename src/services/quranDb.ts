import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { getSurahName } from '@/data/surahs';
import type {
  EditionStatus,
  Lang,
  QuranAyah,
  SpecialAyah,
  SpecialReadingType,
  StoredAyahEntry
} from '@/types';
import { getSecureRandomInt } from '@/utils/date';

const QURAN_API = 'https://api.alquran.cloud/v1';
const DB_NAME = 'namaz-zikir-quran-v1';
const DB_VERSION = 1;
export const ARABIC_EDITION = 'quran-uthmani';
export const TOTAL_QURAN_PAGES = 604;

interface PageRecord {
  edition: string;
  pageNumber: number;
  ayahs: StoredAyahEntry[];
}

interface SpecialRecord {
  type: SpecialReadingType;
  lang: Lang;
  ayahs: SpecialAyah[];
  downloadedAt: number;
}

interface QuranDBSchema extends DBSchema {
  editions: {
    key: string;
    value: EditionStatus;
  };
  pages: {
    key: [string, number];
    value: PageRecord;
    indexes: { by_edition: string };
  };
  specials: {
    key: [SpecialReadingType, Lang];
    value: SpecialRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<QuranDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<QuranDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<QuranDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('editions')) {
          db.createObjectStore('editions', { keyPath: 'edition' });
        }
        if (!db.objectStoreNames.contains('pages')) {
          const store = db.createObjectStore('pages', {
            keyPath: ['edition', 'pageNumber']
          });
          store.createIndex('by_edition', 'edition');
        }
        if (!db.objectStoreNames.contains('specials')) {
          db.createObjectStore('specials', { keyPath: ['type', 'lang'] });
        }
      }
    }).catch((error: unknown) => {
      // Bir kez açılamadıysa sonraki istek yeniden denesin.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export function getTranslationEdition(lang: Lang): string {
  if (lang === 'de') return 'de.aburida';
  if (lang === 'en') return 'en.sahih';
  return 'tr.diyanet';
}

export function getTransliterationEdition(lang: Lang): string {
  return lang === 'tr' ? 'tr.transliteration' : 'en.transliteration';
}

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

interface ApiAyah {
  text: string;
  numberInSurah: number;
  page: number;
  surah?: { number: number };
}

interface ApiFullEditionResponse {
  code: number;
  data: {
    surahs: {
      number: number;
      ayahs: ApiAyah[];
    }[];
  };
}

interface ApiPageResponse {
  code: number;
  data: {
    number: number;
    ayahs: (ApiAyah & { surah: { number: number } })[];
  };
}

interface ApiSpecialResponse {
  code: number;
  data: {
    ayahs: ApiAyah[];
  }[];
}

export async function isFullQuranDownloadedForLang(lang: Lang): Promise<boolean> {
  const db = await getDb();
  const editions = [
    ARABIC_EDITION,
    getTranslationEdition(lang),
    getTransliterationEdition(lang)
  ];
  const statuses = await Promise.all(editions.map((ed) => db.get('editions', ed)));
  return statuses.every((s) => s?.isFull === true);
}

async function getIntersectionPageNumbers(lang: Lang): Promise<number[]> {
  const db = await getDb();
  const [arKeys, trKeys, tlKeys] = await Promise.all([
    db.getAllKeysFromIndex('pages', 'by_edition', ARABIC_EDITION),
    db.getAllKeysFromIndex('pages', 'by_edition', getTranslationEdition(lang)),
    db.getAllKeysFromIndex('pages', 'by_edition', getTransliterationEdition(lang))
  ]);

  const trSet = new Set(trKeys.map((k) => k[1]));
  const tlSet = new Set(tlKeys.map((k) => k[1]));
  return arKeys
    .map((k) => k[1])
    .filter((p) => trSet.has(p) && tlSet.has(p));
}

export async function getDownloadedPageCountForLang(lang: Lang): Promise<number> {
  if (await isFullQuranDownloadedForLang(lang)) return TOTAL_QURAN_PAGES;
  const available = await getIntersectionPageNumbers(lang);
  return available.length;
}

/** Yoksa veya telefonun deposu okunamıyorsa null. */
export async function getRandomAvailableOfflinePage(
  lang: Lang,
  excludePage?: number
): Promise<number | null> {
  try {
    return await pickOfflinePage(lang, excludePage);
  } catch {
    return null;
  }
}

async function pickOfflinePage(lang: Lang, excludePage?: number): Promise<number | null> {
  if (await isFullQuranDownloadedForLang(lang)) {
    let pick = getSecureRandomInt(1, TOTAL_QURAN_PAGES);
    if (excludePage && pick === excludePage) {
      pick = (pick % TOTAL_QURAN_PAGES) + 1;
    }
    return pick;
  }

  const available = await getIntersectionPageNumbers(lang);
  if (available.length === 0) return null;
  const candidates =
    excludePage && available.length > 1
      ? available.filter((p) => p !== excludePage)
      : available;
  return candidates[getSecureRandomInt(0, candidates.length - 1)];
}

export async function downloadFullQuranForLang(
  lang: Lang,
  onProgress?: (stepKey: string, percent: number) => void
): Promise<void> {
  const db = await getDb();
  const transEd = getTranslationEdition(lang);
  const translitEd = getTransliterationEdition(lang);

  const plan: { edition: string; stepKey: string }[] = [
    { edition: ARABIC_EDITION, stepKey: 'downloadStepArabic' },
    { edition: transEd, stepKey: 'downloadStepTranslation' },
    { edition: translitEd, stepKey: 'downloadStepTranslit' }
  ];

  const existingStatuses = await Promise.all(
    plan.map((item) => db.get('editions', item.edition))
  );
  const pending = plan.filter((_, i) => existingStatuses[i]?.isFull !== true);

  if (pending.length === 0) {
    onProgress?.('offlineReady', 100);
    return;
  }

  const totalSteps = pending.length;
  for (let idx = 0; idx < totalSteps; idx++) {
    const { edition, stepKey } = pending[idx];
    const basePct = Math.round((idx / totalSteps) * 100);
    onProgress?.(stepKey, Math.max(5, basePct));

    const res = await fetch(`${QURAN_API}/quran/${edition}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as ApiFullEditionResponse;
    if (json.code !== 200 || !Array.isArray(json.data?.surahs)) {
      throw new Error('INVALID_QURAN_RESPONSE');
    }

    onProgress?.('downloadStepSaving', Math.round(((idx + 0.7) / totalSteps) * 100));

    const pageBuckets = new Map<number, StoredAyahEntry[]>();
    for (const surah of json.data.surahs) {
      for (const ayah of surah.ayahs) {
        const pageNum = Number(ayah.page);
        if (!pageNum) continue;
        let bucket = pageBuckets.get(pageNum);
        if (!bucket) {
          bucket = [];
          pageBuckets.set(pageNum, bucket);
        }
        bucket.push({
          surahNumber: surah.number,
          numberInSurah: ayah.numberInSurah,
          text: stripBom(ayah.text)
        });
      }
    }

    const tx = db.transaction(['pages', 'editions'], 'readwrite');
    const pagesStore = tx.objectStore('pages');
    for (const [pageNumber, ayahs] of pageBuckets.entries()) {
      void pagesStore.put({ edition, pageNumber, ayahs });
    }
    void tx.objectStore('editions').put({
      edition,
      downloadedAt: Date.now(),
      pageCount: pageBuckets.size,
      isFull: pageBuckets.size >= TOTAL_QURAN_PAGES
    });
    await tx.done;

    onProgress?.(stepKey, Math.round(((idx + 1) / totalSteps) * 100));
  }
}

async function fetchAndStoreSinglePage(
  edition: string,
  pageNumber: number
): Promise<StoredAyahEntry[]> {
  const res = await fetch(`${QURAN_API}/page/${pageNumber}/${edition}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as ApiPageResponse;
  if (json.code !== 200 || !Array.isArray(json.data?.ayahs)) {
    throw new Error('INVALID_PAGE_RESPONSE');
  }
  const entries: StoredAyahEntry[] = json.data.ayahs.map((a) => ({
    surahNumber: a.surah.number,
    numberInSurah: a.numberInSurah,
    text: stripBom(a.text)
  }));
  const db = await getDb();
  await db.put('pages', { edition, pageNumber, ayahs: entries });
  return entries;
}

export async function getQuranPage(pageNumber: number, lang: Lang): Promise<QuranAyah[]> {
  const db = await getDb();
  const transEd = getTranslationEdition(lang);
  const translitEd = getTransliterationEdition(lang);

  const [arRec, trRec, tlRec] = await Promise.all([
    db.get('pages', [ARABIC_EDITION, pageNumber]),
    db.get('pages', [transEd, pageNumber]),
    db.get('pages', [translitEd, pageNumber])
  ]);

  let arAyahs = arRec?.ayahs;
  let trAyahs = trRec?.ayahs;
  let tlAyahs = tlRec?.ayahs;

  if (!arAyahs || !trAyahs || !tlAyahs) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('OFFLINE_PAGE_MISSING');
    }
    const [fetchedAr, fetchedTr, fetchedTl] = await Promise.all([
      arAyahs ? Promise.resolve(arAyahs) : fetchAndStoreSinglePage(ARABIC_EDITION, pageNumber),
      trAyahs ? Promise.resolve(trAyahs) : fetchAndStoreSinglePage(transEd, pageNumber),
      tlAyahs ? Promise.resolve(tlAyahs) : fetchAndStoreSinglePage(translitEd, pageNumber)
    ]);
    arAyahs = fetchedAr;
    trAyahs = fetchedTr;
    tlAyahs = fetchedTl;
  }

  return arAyahs.map((ayah, idx) => ({
    arabic: ayah.text,
    text: trAyahs![idx]?.text ?? '',
    trans: tlAyahs![idx]?.text ?? '',
    surahNumber: ayah.surahNumber,
    numberInSurah: ayah.numberInSurah,
    info: `${getSurahName(ayah.surahNumber, lang)} : ${ayah.numberInSurah}`
  }));
}

const SPECIAL_SPECS: Record<
  SpecialReadingType,
  { surah: number; offset: number; limit: number; pagesHint: number[] }
> = {
  kehf_first_10: { surah: 18, offset: 0, limit: 10, pagesHint: [293, 294] },
  kehf_last_10: { surah: 18, offset: 100, limit: 10, pagesHint: [304] },
  qaf_first_10: { surah: 50, offset: 0, limit: 10, pagesHint: [518] },
  qaf_last_10: { surah: 50, offset: 35, limit: 10, pagesHint: [520] },
  amenarresulu: { surah: 2, offset: 284, limit: 2, pagesHint: [49] }
};

export async function getSpecialReading(
  type: SpecialReadingType,
  lang: Lang
): Promise<SpecialAyah[]> {
  const db = await getDb();
  const cached = await db.get('specials', [type, lang]);
  if (cached?.ayahs?.length) {
    return cached.ayahs;
  }

  const spec = SPECIAL_SPECS[type];
  const transEd = getTranslationEdition(lang);
  const translitEd = getTransliterationEdition(lang);

  // Try extracting cleanly from local full/partial pages first (100% offline capable)
  const minNum = spec.offset + 1;
  const maxNum = spec.offset + spec.limit;
  const hintPagesData = await Promise.all(
    spec.pagesHint.map(async (pageNum) => {
      const [ar, tr, tl] = await Promise.all([
        db.get('pages', [ARABIC_EDITION, pageNum]),
        db.get('pages', [transEd, pageNum]),
        db.get('pages', [translitEd, pageNum])
      ]);
      return { ar, tr, tl };
    })
  );

  if (hintPagesData.every((p) => p.ar && p.tr && p.tl)) {
    const collected: SpecialAyah[] = [];
    for (const p of hintPagesData) {
      const arList = p.ar!.ayahs;
      const trList = p.tr!.ayahs;
      const tlList = p.tl!.ayahs;
      for (let i = 0; i < arList.length; i++) {
        const a = arList[i];
        if (
          a.surahNumber === spec.surah &&
          a.numberInSurah >= minNum &&
          a.numberInSurah <= maxNum
        ) {
          collected.push({
            arabic: a.text,
            mean: trList[i]?.text ?? '',
            trans: tlList[i]?.text ?? '',
            number: a.numberInSurah
          });
        }
      }
    }
    if (collected.length === spec.limit) {
      await db.put('specials', { type, lang, ayahs: collected, downloadedAt: Date.now() });
      return collected;
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('OFFLINE_SPECIAL_MISSING');
  }

  const url = `${QURAN_API}/surah/${spec.surah}/editions/${ARABIC_EDITION},${transEd},${translitEd}?offset=${spec.offset}&limit=${spec.limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as ApiSpecialResponse;
  if (json.code !== 200 || !Array.isArray(json.data) || json.data.length < 3) {
    throw new Error('INVALID_SPECIAL_RESPONSE');
  }

  const processed: SpecialAyah[] = json.data[0].ayahs.map((a, i) => ({
    arabic: stripBom(a.text),
    mean: stripBom(json.data[1].ayahs[i]?.text ?? ''),
    trans: stripBom(json.data[2].ayahs[i]?.text ?? ''),
    number: a.numberInSurah
  }));

  await db.put('specials', { type, lang, ayahs: processed, downloadedAt: Date.now() });
  return processed;
}

export async function clearQuranDb(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['editions', 'pages', 'specials'], 'readwrite');
  await Promise.all([
    tx.objectStore('editions').clear(),
    tx.objectStore('pages').clear(),
    tx.objectStore('specials').clear(),
    tx.done
  ]);
}
