// Saat uygulamasını ve kadranı, kablosuz hata ayıklamayla saate kurar (saate-kur.bat bunu çalıştırır).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => {
  console.error(`\nDURDU: ${message}\n`);
  process.exit(1);
};
const FILES = ['namaz-ve-zikir-saat.apk', 'namaz-ve-zikir-kadran.apk'].map((name) => join(root, 'release', name));
for (const file of FILES) if (!existsSync(file)) fail(`${file} yok. Önce yayin-apk.bat çalıştır.`);

const sdk = [process.env.ANDROID_HOME, join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk'), join(homedir(), 'Library/Android/sdk'), join(homedir(), 'Android/Sdk')];
const adbPath = sdk.filter(Boolean).flatMap((home) => ['adb.exe', 'adb'].map((name) => join(home, 'platform-tools', name))).find(existsSync) ?? 'adb';
const adb = (...args) => {
  const { stdout, stderr, error } = spawnSync(adbPath, args, { encoding: 'utf-8' });
  if (error) fail('adb bulunamadı. Android Studio kurulu mu?');
  return `${stdout}${stderr}`.trim();
};
/** Bağlı aygıtlardan yalnızca saat olanlar; telefona yanlışlıkla kurulmasın. */
const watches = () =>
  adb('devices')
    .split(/\r?\n/)
    .map((line) => line.match(/^(\S+)\s+device$/)?.[1])
    .filter((id) => id && adb('-s', id, 'shell', 'getprop', 'ro.build.characteristics').includes('watch'));

let found = watches();
if (!found.length) {
  console.log(`Saatte: Ayarlar > Sistem > Hakkında > Sürümler > Derleme numarasına 7 kez dokun.
Sonra Ayarlar > Geliştirici seçenekleri > Kablosuz hata ayıklama'yı aç. Saat ve bilgisayar aynı Wi-Fi'de olsun.
`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pair = (await rl.question('"Yeni cihaz eşle" ekranındaki adres (örn. 192.168.1.20:37123; daha önce eşlendiyse boş bırak): ')).trim();
  if (pair) {
    const code = (await rl.question('Aynı ekrandaki 6 haneli kod: ')).trim();
    console.log(adb('pair', pair, code));
  }
  const address = (await rl.question('Kablosuz hata ayıklama ekranının üstündeki adres (kapı numarası farklıdır): ')).trim();
  rl.close();
  if (address) console.log(adb('connect', address));
  found = watches();
}
if (!found.length) fail('Saat bulunamadı. Adresleri ve Wi-Fi bağlantısını denetle.');
if (found.length > 1) fail(`Birden çok saat bağlı: ${found.join(', ')}. Yalnızca birini bırak.`);

for (const file of FILES) {
  console.log(`Kuruluyor: ${file}`);
  const out = adb('-s', found[0], 'install', '-r', file);
  if (!out.includes('Success')) fail(out);
}
console.log('\nKuruldu. Telefonda da aynı sürüm olmalı. Kadranı seçmek için saatte kadrana basılı tut.');
