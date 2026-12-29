// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (data: unknown) => void;
const phone = vi.hoisted(() => ({ listeners: {} as Record<string, Listener>, calls: [] as string[] }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => ({
    addListener: async (name: string, listener: Listener) => {
      phone.listeners[name] = listener;
      return { remove: async () => void delete phone.listeners[name] };
    },
    startOrientation: async () => {
      phone.calls.push('start');
      return { compass: true, turn: true, lens: { focal: 0.75, x: 0, y: 0, exact: false } };
    },
    measureTurn: async ({ on }: { on: boolean }) => void phone.calls.push(on ? 'turn' : 'cancel'),
    stopOrientation: async () => void phone.calls.push('stop')
  })
}));

import { QiblaView } from '@/components/views/QiblaView';
import { AppProvider } from '@/context/AppContext';

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
/** Yatan telefon; üst kenarı manyetik kuzeyden saat yönünde deg kadar dönük. */
const flat = (deg: number) => [0, 0, Math.sin((-deg * Math.PI) / 360), Math.cos((-deg * Math.PI) / 360)];
/** Aynı telefon, üst kenarı raised, sağ kenarı side derece yukarıda. */
const tilted = (deg: number, raised: number, side: number) => {
  const half = (d: number) => [Math.sin((d * Math.PI) / 360), Math.cos((d * Math.PI) / 360)];
  const mul = ([x, y, z, w]: number[], [a, b, c, d]: number[]) => [w * a + x * d + y * c - z * b, w * b - x * c + y * d + z * a, w * c + x * b - y * a + z * d, w * d - x * a - y * b - z * c];
  const [sx, cx] = half(raised);
  const [sy, cy] = half(-side);
  return mul(mul(flat(deg), [sx, 0, 0, cx]), [0, sy, 0, cy]);
};
/** Son bir saniyenin ölçümleri; ago: basıştan bu kadar önceye kadar (ms). */
const sendTilted = async (deg: number, raised: number, side: number) => {
  for (let i = 0; i < 40; i++) {
    act(() => phone.listeners.orientation({ abs: tilted(deg, raised, side), rel: tilted(deg + 70, raised, side), error: 6, field: 48, down: 41, at: Date.now() - (39 - i) * 25, run: 1 }));
  }
  await settle();
};
/** Aşağı parça, alan bozuk değilse İstanbul'daki gibidir. */
const send = async (deg: number, field = 48, down = field * 0.85, run = 1, at = Date.now()) => {
  for (let i = 0; i < 40; i++) {
    act(() => phone.listeners.orientation({ abs: flat(deg), rel: flat(deg + 70), error: 6, field, down, at: at - (39 - i) * 25, run }));
  }
  await settle();
};
/** Jiroskopun yönü oturana kadar beklenmiş sayılır. */
const settled = async (deg: number, field = 48) => {
  await send(deg, field, undefined, 1, Date.now() - 6000);
  await send(deg, field);
};
const title = () => screen.getByTestId('qibla-title').textContent;
const saved = () => JSON.parse(localStorage.getItem('appSettings')!).qibla;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('appLang', '"tr"');
  localStorage.setItem('coords', '{"lat":41.0082,"lng":28.9784}');
  localStorage.setItem('appSettings', JSON.stringify({ qibla: { auto: false, last: 'compass' } }));
  phone.calls = [];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const show = async () => {
  render(
    <AppProvider>
      <QiblaView onClose={() => {}} />
    </AppProvider>
  );
  await settle();
};

describe('Kıble ekranı', () => {
  it('pusulaya manyetik sapmayı ekler ve ne kadar döneceğini söyler', async () => {
    await show();
    // İstanbul: kıble 151,5; sapma 6,1 doğu. Pusula 121,5 iken gerçek yön 127,6.
    await send(121.5);
    expect(title()).toBe('24° sağa dön');
    await send(145.5);
    expect(title()).toBe('Kıble burada');
    await send(170);
    expect(title()).toBe('25° sola dön');
    expect(screen.getByText(/Hata payı ±6°/)).toBeTruthy();
  });

  it('yana yatırınca yön kaymaz, terazi eğimi gösterir ve düzeltmeyi söyler', async () => {
    await show();
    await send(121.5);
    const level = () => screen.getByRole('img', { name: /^Eğim/ });
    expect(level().getAttribute('data-flat')).toBe('true');
    for (const [raised, side] of [[0, 9], [0, -20], [25, 15], [40, -10]]) {
      await sendTilted(121.5, raised, side);
      expect(title()).toBe('24° sağa dön');
    }
    expect(level().getAttribute('data-flat')).toBe('false');
    expect(screen.getByText(/nokta halkaya girsin/)).toBeTruthy();
    // Sağ kenar yukarıdayken nokta sağa kayar.
    await sendTilted(121.5, 0, 5);
    expect(level().getAttribute('aria-label')).toBe('Eğim 5°');
    expect(Number(level().querySelectorAll('circle')[1].getAttribute('cx'))).toBeGreaterThan(5);
    expect(screen.queryByText(/nokta halkaya girsin/)).toBeNull();
  });

  it('ipuçları açık olan yöntemi anlatır', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'İpuçları' }));
    expect(screen.getByRole('dialog', { name: 'Daha doğru bulmak için' })).toBeTruthy();
    expect(screen.getByText(/mıknatıslı kılıftan ve hoparlörden/)).toBeTruthy();
  });

  it('manyetik alan bozulunca uyarır', async () => {
    await show();
    await send(100, 47);
    expect(screen.queryByText(/pusula şaşıyor/)).toBeNull();
    await send(100, 90);
    expect(screen.getByText(/pusula şaşıyor/)).toBeTruthy();
  });

  it('gücü normal ama eğimi bozuk alanda da uyarır', async () => {
    await show();
    await send(100, 48, 30);
    expect(screen.getByText(/pusula şaşıyor/)).toBeTruthy();
  });

  it('bir tur dönerek ayarlanınca yön jiroskoptan alınır', async () => {
    await show();
    await settled(121.5);
    fireEvent.click(screen.getByRole('button', { name: /Bir tur dönerek/ }));
    expect(title()).toBe('Yerinde bir tur dön');
    act(() => phone.listeners.turn({ progress: 0.5, run: 1 }));
    expect(screen.getByRole('img', { name: '%50' })).toBeTruthy();
    // Pusula 10 derece şaşıyordu: manyetik kuzey jiroskopta 60 derecede.
    act(() => phone.listeners.turn({ progress: 1, north: 60, error: 3, run: 1 }));
    await send(121.5);
    expect(title()).toBe('14° sağa dön');
    expect(screen.getByText(/dönerek ayarlandı, hata payı ±(3|4)°/)).toBeTruthy();
    expect(phone.calls).toEqual(['start', 'turn']);
  });

  it('çevredeki metal ağır basarsa ayar kullanılmaz, vazgeçince pusulaya dönülür', async () => {
    await show();
    await settled(121.5);
    fireEvent.click(screen.getByRole('button', { name: /Bir tur dönerek/ }));
    act(() => phone.listeners.turn({ progress: 1, north: 60, error: 20, run: 1 }));
    expect(screen.getByText(/ayar yapılamadı/)).toBeTruthy();
    expect(title()).toBe('24° sağa dön');
    fireEvent.click(screen.getByRole('button', { name: /Bir tur dönerek/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    await settle();
    expect(phone.calls).toEqual(['start', 'turn', 'turn', 'cancel']);
    expect(title()).toBe('24° sağa dön');
  });

  it('tur sürerken sensör yeniden açılırsa tur bırakılır', async () => {
    await show();
    await settled(121.5);
    fireEvent.click(screen.getByRole('button', { name: /Bir tur dönerek/ }));
    act(() => phone.listeners.turn({ progress: 0.5, run: 1 }));
    await send(121.5, 48, 41, 2);
    expect(phone.calls).toEqual(['start', 'turn', 'cancel']);
    expect(title()).toBe('24° sağa dön');
  });

  it('gölgede de sensör açık kalır, bulunan yön kaybolmasın', async () => {
    await show();
    fireEvent.click(screen.getByRole('tab', { name: 'Gölge' }));
    await settle();
    expect(phone.calls).toEqual(['start']);
    expect(saved().last).toBe('shadow');
  });

  /** Kutunun boyu jsdom'da sıfırdır; 400x400 sayılır, ortası (200, 200). */
  const openMap = async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    await show();
    fireEvent.click(screen.getByRole('tab', { name: 'Harita' }));
    await settle();
  };
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const closed = (name: string) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) => {
    const event = new MouseEvent(type.toLowerCase(), { bubbles: true, clientX: x, clientY: y });
    fireEvent(screen.getByTestId('qibla-map'), Object.assign(event, { pointerId: 1 }));
  };

  it('haritada görülen yere doğrultunca kıbleye döndürür, pusulaya bakmaz', async () => {
    await openMap();
    expect(title()).toBe('Neredesin?');
    press('Buradayım');
    expect(title()).toBe('Gördüğün bir yere dokun');
    expect(closed('Burayı görüyorum')).toBe(true);
    // Tam doğudaki bir yer: 180 piksel sağda.
    touch('pointerDown', 380, 200);
    touch('pointerMove', 383, 202);
    touch('pointerUp', 383, 202);
    press('Burayı görüyorum');
    expect(title()).toBe('Telefonu oraya doğrult');
    expect(screen.getByText('Kıble, seçtiğin yerin 62° sağında.')).toBeTruthy();
    expect(closed('Oraya bakıyorum')).toBe(true);
    // Jiroskopun yönü daha oturmadı.
    await send(10, 90, 70, 1, Date.now() - 5000);
    expect(closed('Oraya bakıyorum')).toBe(true);
    // Pusula metal yüzünden bambaşka bir yönü gösterse de sonuç değişmez.
    await send(10, 90);
    press('Oraya bakıyorum');
    await send(10, 90);
    expect(title()).toBe('62° sağa dön');
    await send(50, 90);
    expect(title()).toBe('22° sağa dön');
    await send(71.6, 90);
    expect(title()).toBe('Kıble burada');
    // Sensör yeniden açılınca telefonun yönü bilinmez.
    await send(71.6, 90, 70, 2);
    expect(title()).toBe('Telefonu oraya doğrult');
    expect(closed('Oraya bakıyorum')).toBe(true);
  });

  /** Kuzeydeki yeri hatırlayan harita, doğrultma adımında. */
  const openFace = async () => {
    localStorage.setItem('qiblaSpots', JSON.stringify([{ near: { lat: 41.0083, lng: 28.9785 }, here: { lat: 41.0082, lng: 28.9784 }, mark: { lat: 41.02, lng: 28.9784 } }]));
    await openMap();
    press('Evet, buradayım');
  };

  it('basarken telefon sarsılırsa sarsıntıdan önceki yön alınır', async () => {
    await openFace();
    await settled(200);
    // Basış anında telefon 12 derece döndü.
    act(() => phone.listeners.orientation({ abs: flat(212), rel: flat(282), error: 6, field: 48, down: 41, at: Date.now(), run: 1 }));
    press('Oraya bakıyorum');
    await send(200);
    expect(title()).toBe('152° sağa dön');
  });

  it('telefon durmuyorsa bekler, durunca kendiliğinden alır; yön öbür sekmelerde de geçerlidir', async () => {
    await openFace();
    await send(200, 48, 41, 1, Date.now() - 6000);
    for (let i = 0; i < 40; i++) {
      act(() => phone.listeners.orientation({ abs: flat(200), rel: flat(270 + (i % 8) * 3), error: 6, field: 48, down: 41, at: Date.now() - (39 - i) * 25, run: 1 }));
    }
    press('Oraya bakıyorum');
    await settle();
    expect(title()).toBe('Telefonu oraya doğrult');
    expect(closed('Kıpırdatma…')).toBe(true);
    for (let i = 0; i < 36; i++) {
      act(() => phone.listeners.orientation({ abs: flat(200), rel: flat(270), error: 6, field: 48, down: 41, at: Date.now(), run: 1 }));
      await new Promise((r) => setTimeout(r, 25));
    }
    await settle();
    expect(title()).toBe('152° sağa dön');
    // Pusula 200 dereceyi gösteriyor ama yön haritadan alınır.
    fireEvent.click(screen.getByRole('tab', { name: 'Pusula' }));
    await send(200);
    expect(title()).toBe('152° sağa dön');
    expect(screen.getByText(/seçtiğin yerden alındı/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Harita' }));
    await settle();
    expect(title()).toBe('152° sağa dön');
  });

  it('kamerayla nişanda görüntünün ortası esas alınır; telefon yatıkken basılamaz', async () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    const track = { stop: vi.fn() };
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }) }, configurable: true });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    await openFace();
    await settled(200);
    press('Kamerayla nişan al');
    await settle();
    expect(screen.getByTestId('qibla-aim')).toBeTruthy();
    expect(closed('Oraya bakıyorum')).toBe(true);
    // Dik; uzun kenarının çevresinde 6 derece dönük, yani kamera uzun kenarın 6 derece sağına bakıyor.
    await sendTilted(200, 95, 6);
    expect(closed('Oraya bakıyorum')).toBe(false);
    press('Oraya bakıyorum');
    await settle();
    expect(track.stop).toHaveBeenCalled();
    // Kuzey kameranın baktığı yerdi: telefon yatınca uzun kenar kuzeyin 6 derece soluna bakar.
    await send(200);
    const [, n] = /^(\d+)° sağa dön$/.exec(title()!)!;
    expect(Math.abs(Number(n) - 158)).toBeLessThanOrEqual(1);
    Reflect.deleteProperty(navigator, 'maxTouchPoints');
    Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  it('aynı yerde yeniden açılınca seçilen yeri hatırlar', async () => {
    localStorage.setItem('qiblaSpots', JSON.stringify([{ near: { lat: 41.0083, lng: 28.9785 }, here: { lat: 41.0082, lng: 28.9784 }, mark: { lat: 41.02, lng: 28.9784 } }]));
    await openMap();
    expect(title()).toBe('Yine burada mısın?');
    press('Evet, buradayım');
    await send(200, 48, 41, 1, Date.now() - 5000);
    await send(200);
    press('Oraya bakıyorum');
    await send(200);
    expect(title()).toBe('152° sağa dön');
    press('Yeniden doğrult');
    press('Başka yer seç');
    expect(title()).toBe('Gördüğün bir yere dokun');
  });

  it('kaydırmak yer seçmez, yakın yer uyarır, başka yerdeyim deyince baştan başlar', async () => {
    localStorage.setItem('qiblaSpots', JSON.stringify([{ near: { lat: 41.0083, lng: 28.9785 }, here: { lat: 41.0082, lng: 28.9784 }, mark: { lat: 41.02, lng: 28.9784 } }]));
    await openMap();
    press('Başka yerdeyim');
    expect(title()).toBe('Neredesin?');
    press('Buradayım');
    touch('pointerDown', 200, 200);
    touch('pointerMove', 260, 200);
    touch('pointerUp', 260, 200);
    expect(closed('Burayı görüyorum')).toBe(true);
    // Harita 60 piksel sağa kaydı, bulunulan yer de; ondan 20 piksel ötesi 20 metre bile değil.
    touch('pointerDown', 280, 200);
    touch('pointerUp', 280, 200);
    expect(screen.getByText(/çok yakın/)).toBeTruthy();
  });

  it('kapatılan yöntem sekmelerden kalkar ve ayar saklanır', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'Kıble ayarları' }));
    fireEvent.click(screen.getByRole('switch', { name: /^Harita/ }));
    await settle();
    expect(screen.queryByRole('tab', { name: 'Harita' })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(saved().map).toBe(false);
  });
});
