import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const html = readFileSync(resolve(root, 'index.html'), 'utf-8');
const links = [...html.matchAll(/apple-touch-startup-image" media="([^"]+)" href="([^"]+)"/g)];

describe('iPhone açılış resimleri', () => {
  it('her resim, bağlandığı ekranla tam aynı ölçüde; açık ve koyu hâli var', () => {
    expect(links.length).toBeGreaterThan(0);
    const screens = new Map<string, string[]>();
    for (const [, media, href] of links) {
      const value = (name: string) => Number(media.match(new RegExp(`${name}: (\\d+)`))?.[1]);
      const ratio = value('device-pixel-ratio');
      // PNG başlığında genişlik 16., yükseklik 20. bayttan başlar.
      const png = readFileSync(resolve(root, 'public', href.slice(1)));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], href).toEqual([
        value('device-width') * ratio,
        value('device-height') * ratio
      ]);
      const screen = media.split(' and (prefers')[0];
      screens.set(screen, [...(screens.get(screen) ?? []), media.match(/scheme: (\w+)/)?.[1] ?? '']);
    }
    for (const [screen, themes] of screens) expect(themes.sort(), screen).toEqual(['dark', 'light']);
  });
});
