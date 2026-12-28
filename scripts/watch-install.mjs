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
  // Ağ engelliyse adb hiç yanıt vermeden bekleyebilir; kurulumun süresi sınırlanmaz.
  const timeout = ['pair', 'connect'].includes(args[0]) ? 20_000 : undefined;
  const { stdout, stderr, error } = spawnSync(adbPath, args, { encoding: 'utf-8', timeout });
  if (error?.code === 'ETIMEDOUT') return 'Yanıt gelmedi.';
  if (error) fail('adb bulunamadı. Android Studio kurulu mu?');
  return `${stdout}${stderr}`.trim();
};
/** Bağlı aygıtlardan yalnızca saat olanlar; telefona yanlışlıkla kurulmasın. */
const watches = () =>
  adb('devices')
    .split(/\r?\n/)
    .map((line) => line.match(/^(\S+)\s+device$/)?.[1])
    .filter((id) => id && adb('-s', id, 'shell', 'getprop', 'ro.build.characteristics').includes('watch'));

/** Soruyu, geçerli bir yanıt gelene kadar yineler. Tırnak içindeki adlar saatin ekranında yazan İngilizce adlardır. */
async function ask(rl, question, valid, hint, optional = false) {
  for (;;) {
    const answer = (await rl.question(question)).trim();
    if ((optional && !answer) || valid.test(answer)) return answer;
    console.log(`   Olmadı. ${hint}`);
  }
}
const IP = /^\d{1,3}(\.\d{1,3}){3}(:\d{2,5})?$/;
const PORT = /^\d{2,5}$/;

/**
 * Olmadıysa nedenini söyler. "Bağlantı reddedildi" yanıtına güvenilmez, onu yönlendirici de verebilir;
 * aygıt ping'e yanıt veriyorsa veya donanım adresi ağda görünüyorsa saate ulaşılmış demektir.
 */
function whyFailed(ip, seen) {
  const run = (command, ...args) => spawnSync(command, args, { encoding: 'utf-8', timeout: 8_000 }).stdout ?? '';
  const visible = /TTL=/i.test(run('ping', process.platform === 'win32' ? '-n' : '-c', '2', ip)) || /([0-9a-f]{1,2}[-:]){5}[0-9a-f]{1,2}/i.test(run('arp', '-a', ip));
  return visible ? seen : NO_ROUTE;
}
const NO_ROUTE = `NEDEN: Bilgisayar saate hiç ulaşamıyor. Kod değil, ağ sorunu.
  - "IP address" doğru mu?
  - Misafir ve IoT ağları aygıtların birbirini görmesini engelleyebilir. Saati ve bilgisayarı ana ağa
    veya telefonun hotspot'una (2.4 GHz) bağlayıp yeniden dene.`;

async function connectWatch() {
  console.log(`
SAATTE HAZIRLIK (adlar saatin ekranındaki gibi)
  1. Settings > System > About > Versions > "Build number": 7 kez dokun.
  2. Settings > Developer options > "ADB debugging": aç.
  3. Settings > Developer options > "Wireless debugging": aç. Sorarsa "Always allow on this network" seç.
  Saat ve bilgisayar aynı Wi-Fi'de olmalı.
`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let ip = '';
  for (;;) {
    console.log('ADIM 1/2, EŞLEME: saatte "Wireless debugging" > "Pair new device" ekranını aç ve açık tut.');
    console.log('(Bu bilgisayarı daha önce eşlediysen boş bırakıp Enter\'a bas.)');
    const typed = await ask(rl, '  "IP address": ', IP, 'Örnek: 192.168.1.20', true);
    if (!typed) break;
    const [host, given] = typed.split(':');
    ip = host;
    const port = given ?? (await ask(rl, '  "Port": ', PORT, 'Yalnızca rakam, örnek: 37123'));
    const code = await ask(rl, '  "Wi-Fi pairing code" (6 rakam): ', /^\d{6}$/, '6 rakam olmalı, boşluksuz yaz.');
    const out = adb('pair', `${ip}:${port}`, code);
    console.log(`  ${out}\n`);
    if (out.includes('Successfully paired')) break;
    console.log(whyFailed(ip, 'NEDEN: Saat ağda görünüyor; "Port" veya "Wi-Fi pairing code" yanlış ya da ekran kapanmış.'));
    console.log('Yeniden denerken saatte "Pair new device" ekranını kapatıp aç; Port ve kod her seferinde değişir.\n');
  }
  while (!watches().length) {
    console.log('ADIM 2/2, BAĞLANMA: saatte bir geri git, "Wireless debugging" ana ekranına bak. Buradaki Port farklıdır.');
    const typed = ip || (await ask(rl, '  "IP address": ', IP, 'Örnek: 192.168.1.20'));
    const [host, given] = typed.split(':');
    const port = given ?? (await ask(rl, '  "Port" (ana ekrandaki): ', PORT, 'Yalnızca rakam, örnek: 41235'));
    console.log(`  ${adb('connect', `${host}:${port}`)}\n`);
    if (watches().length) break;
    ip = '';
    console.log(whyFailed(host, 'NEDEN: Saat ağda görünüyor ama "Port" yanlış veya eşleme yapılmamış. Eşlemediysen önce "Pair new device" ile eşle; betiği kapatıp yeniden aç.'));
    console.log('Bağlanamadı. Ana ekrandaki "IP address" ve "Port" değerini yeniden yaz (vazgeçmek için Ctrl+C).\n');
  }
  rl.close();
}

let found = watches();
if (!found.length) {
  await connectWatch();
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
