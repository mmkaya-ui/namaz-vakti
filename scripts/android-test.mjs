// APK'yı sanal telefonlarda dener: npm run android:test
//
// Bilgisayarda kurulu her Android sürümü (15 ve üstü) için kendi geçici sanal telefonunu oluşturur,
// uygulamayı kurar, telefon testlerini çalıştırır ve sonuçları (özet, ölçümler, ekran görüntüleri,
// kayıtlar) test-sonuclari/ klasörüne koyar. Geçici telefonlar sonunda silinir; senin Android
// Studio'daki sanal telefonlarına dokunulmaz.
//
// Seçenekler:
//   --liste            kurulu Android sürümlerini ve sanal telefonları gösterir, test yapmaz
//   --api=36,37        yalnızca bu Android sürümleri
//   --avd=ad1,ad2      geçici telefon yerine Android Studio'daki bu sanal telefonlar
//   --telefon          USB ile bağlı gerçek telefonda dener (uygulama kuruluysa dokunmaz, sorar)
//   --hepsi            ilk ekranda hata olsa da öteki ekran boyutlarını dener
//   --hizli            yalnızca telefonun kendi ekranıyla, diğer ekran boyutlarını atlar
//   --test=h1,w3       yalnızca adı böyle başlayan testler, telefonun kendi ekranında
//   --ekran=pixel-9    yalnızca bu ekran boyutları (SCREENS içindeki id'ler); yarım kalanı yinelemek için
//   --derleme-hazir    APK'yı yeniden derlemez (Gradle görevi bunu kullanır)
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradle, run } from './gradle.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android');
const results = join(root, 'test-sonuclari');
const avdHome = join(android, 'build', 'telefon-testi', 'avd');
const win = process.platform === 'win32';
const exe = win ? '.exe' : '';
const PKG = 'app.namazvezikir.android';
const TEST_PKG = `${PKG}.test`;
const PORT = 5580;

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const value = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

/** Ekran ölçüleri gerçek telefonlardan. Yazılımı değil, yalnızca ekranı taklit eder. */
const SCREENS = [
  { id: 'kendi-ekrani', name: 'telefonun kendi ekranı', tests: 'hepsi' },
  { id: 'galaxy-s24', name: 'Galaxy S24 ekranı', size: '1080x2340', density: 480, tests: 'gorunum' },
  { id: 'galaxy-buyuk-yazi', name: 'Galaxy S24 ekranı, büyük yazı', size: '1080x2340', density: 480, font: 1.3, tests: 'gorunum' },
  { id: 'pixel-9', name: 'Pixel 9 ekranı', size: '1080x2424', density: 420, tests: 'gorunum' },
  { id: 'katlanir', name: 'açık katlanır telefon ekranı', size: '2076x2152', density: 390, tests: 'gorunum' }
];
const VIEW_TESTS = [
  'ZikrPhoneTest#a1_ekranlar_acilir',
  'ZikrPhoneTest#b3_kilit_ekraninda_gorunur',
  'ZikrPhoneTest#d1_yuzen_sayac_uc_bicim',
  'widget.WidgetPhoneTest#w3_butun_boyutlarda_tasmaz',
  'widget.WidgetPhoneTest#w6_boyutlandirinca_yazi_olceklenir',
  'widget.WidgetPhoneTest#w8_tasarim_ekrani'
]
  .map((t) => `${PKG}.${t}`)
  .join(',');

/** --test ile seçilenler, AndroidJUnitRunner'ın beklediği "sınıf#test" biçiminde. */
function chosenTests() {
  const prefixes = value('test')?.split(',');
  if (!prefixes) return '';
  const folder = join(android, 'app/src/androidTest/java/app/namazvezikir/android');
  const found = ['ZikrPhoneTest', 'widget/WidgetPhoneTest', 'widget/BoardPhoneTest'].flatMap((file) =>
    [...readFileSync(join(folder, `${file}.kt`), 'utf-8').matchAll(/@Test\s+fun (\w+)\(/g)]
      .filter(([, name]) => prefixes.some((prefix) => name.startsWith(prefix)))
      .map(([, name]) => `${PKG}.${file.replace('/', '.')}#${name}`)
  );
  if (!found.length) stop(`--test=${value('test')} ile başlayan test yok`);
  return found.join(',');
}

const diary = join(results, 'gunluk.txt');
const log = (text = '') => {
  console.log(text);
  if (existsSync(results)) appendFileSync(diary, `${new Date().toLocaleTimeString('tr-TR')} ${text}\n`);
};
const stop = (text) => {
  log(`\nDURDU: ${text}\n`);
  process.exit(1);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- Araçlar ------------------------------------------------------------------

function findSdk() {
  const local = join(android, 'local.properties');
  if (existsSync(local)) {
    const raw = readFileSync(local, 'utf-8').match(/^sdk\.dir=(.+)$/m)?.[1];
    if (raw) {
      const path = raw.trim().replace(/\\(.)/g, '$1');
      if (existsSync(path)) return path;
    }
  }
  const guesses = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), 'AppData/Local/Android/Sdk'), join(homedir(), 'Library/Android/sdk'), join(homedir(), 'Android/Sdk')];
  return guesses.find((path) => path && existsSync(path)) ?? stop('Android SDK bulunamadı. Android Studio kurulu mu?');
}

const sdk = findSdk();
const adbPath = join(sdk, 'platform-tools', `adb${exe}`);
const emulatorPath = join(sdk, 'emulator', `emulator${exe}`);
if (!existsSync(adbPath)) stop(`adb bulunamadı: ${adbPath}`);

function adb(serial, command, options = {}) {
  const out = spawnSync(adbPath, [...(serial ? ['-s', serial] : []), ...command], {
    encoding: options.binary ? 'buffer' : 'utf-8',
    maxBuffer: 1 << 28,
    timeout: options.timeout ?? 60_000,
    input: options.input
  });
  return options.binary ? out.stdout : `${out.stdout ?? ''}${out.stderr ?? ''}`.trim();
}
const shell = (serial, command, options) => adb(serial, ['shell', command], options);

// ---- Derleme ------------------------------------------------------------------

async function build() {
  log('Web ekranı ve APK derleniyor (ilk sefer birkaç dakika sürebilir)');
  const logFile = join(results, 'derleme.txt');
  if (!(await run('npm', ['run', 'android:test:hazirla'], { cwd: root, logFile }))) stop('Web ekranı derlenemedi. Ayrıntı: test-sonuclari/derleme.txt');
  const tasks = [':app:testDebugUnitTest', ':app:assembleDebug', ':app:assembleDebugAndroidTest'];
  if (!(await gradle(tasks, { logFile }))) stop('APK derlenemedi. Ayrıntı: test-sonuclari/derleme.txt');
  log('Derleme tamam');
}

// ---- Telefonlar ---------------------------------------------------------------

/** Emülatör komutunun kısa çıktısı. */
const emulatorSays = (...command) => {
  const out = spawnSync(emulatorPath, command, { encoding: 'utf-8', timeout: 40_000 });
  return `${out.stdout ?? ''}${out.stderr ?? ''}${out.error ? out.error.message : ''}`.trim();
};

const avds = () => (existsSync(emulatorPath) ? emulatorSays('-list-avds').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[\w.-]+$/.test(l)) : []);

const folders = (path) => (existsSync(path) ? readdirSync(path, { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name) : []);

/** SDK'da kurulu Android sürümleri; her sürümden telefon için en uygun bir tane. */
function images() {
  const abi = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';
  const base = join(sdk, 'system-images');
  const found = [];
  for (const platform of folders(base)) {
    for (const tag of folders(join(base, platform))) {
      if (!existsSync(join(base, platform, tag, abi, 'system.img')) || /wear|tv|automotive|desktop|xr|glass/.test(tag)) continue;
      const info = join(base, platform, tag, abi, 'source.properties');
      const text = existsSync(info) ? readFileSync(info, 'utf-8') : '';
      const api = Number(text.match(/AndroidVersion\.ApiLevel=(\d+)/)?.[1] ?? platform.match(/android-(\d+)/)?.[1] ?? 0);
      const preview = /AndroidVersion\.CodeName=\S/.test(text);
      found.push({ platform, tag, abi, api: preview ? api + 1 : api, preview });
    }
  }
  const worth = (i) => (i.tag.includes('ps16k') ? 0 : 2) + (i.tag.startsWith('google_apis') ? 1 : 0) + (i.preview ? 0 : 4);
  const best = new Map();
  for (const image of found.sort((a, b) => a.platform.localeCompare(b.platform, 'en', { numeric: true }))) {
    const old = best.get(image.api);
    if (!old || worth(image) >= worth(old)) best.set(image.api, image);
  }
  return [...best.values()].sort((a, b) => a.api - b.api);
}

/** Bir Android sürümü için bu testin kendi sanal telefonu. */
function makeAvd(image) {
  const name = `test_api${image.api}`;
  const folder = join(avdHome, `${name}.avd`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(avdHome, `${name}.ini`), `avd.ini.encoding=UTF-8\npath=${folder}\ntarget=${image.platform}\n`);
  const sep = win ? '\\' : '/';
  const config = {
    AvdId: name,
    'avd.ini.displayname': name,
    'avd.ini.encoding': 'UTF-8',
    'PlayStore.enabled': 'no',
    'abi.type': image.abi,
    'disk.dataPartition.size': '6G',
    'hw.accelerometer': 'yes',
    'hw.audioInput': 'no',
    'hw.battery': 'yes',
    'hw.camera.back': 'emulated',
    'hw.camera.front': 'none',
    'hw.cpu.arch': image.abi === 'x86_64' ? 'x86_64' : 'arm64',
    'hw.cpu.ncore': '4',
    'hw.gpu.enabled': 'yes',
    'hw.gpu.mode': 'auto',
    'hw.initialOrientation': 'portrait',
    'hw.keyboard': 'yes',
    'hw.lcd.density': '420',
    'hw.lcd.height': '2400',
    'hw.lcd.width': '1080',
    'hw.mainKeys': 'no',
    'hw.ramSize': '3072',
    'hw.sdCard': 'no',
    'image.sysdir.1': ['system-images', image.platform, image.tag, image.abi, ''].join(sep),
    'skin.dynamic': 'yes',
    'skin.name': '1080x2400',
    'skin.path': '_no_skin',
    'tag.id': image.tag,
    target: image.platform,
    'vm.heapSize': '256'
  };
  writeFileSync(join(folder, 'config.ini'), Object.entries(config).map(([k, v]) => `${k}=${v}\n`).join(''));
  return name;
}

const kill = (pid) => (win ? spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) : spawnSync('kill', ['-9', String(pid)], { stdio: 'ignore' }));

/** Yarıda kesilmiş önceki testten kalan sanal telefon. Yalnızca bu testin kapı numarasıyla açılmış olanlar kapatılır. */
function closeLeftovers() {
  if (!win) return false;
  const script = `Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'emulator.exe' -or $_.Name -like 'qemu-system*') -and $_.CommandLine -match '-port ${PORT}( |$)' } | ForEach-Object { $_.ProcessId }`;
  const out = spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf-8', timeout: 40_000 }).stdout ?? '';
  const left = out.split(/\s+/).filter((p) => /^\d+$/.test(p));
  for (const pid of left) {
    log(`   Önceki testten kalan sanal telefon kapatıldı (${pid})`);
    kill(pid);
  }
  return left.length > 0;
}

const states = () =>
  Object.fromEntries(adb(null, ['devices'], { timeout: 15_000 }).split(/\r?\n/).map((l) => l.trim().split(/\t/)).filter((l) => l.length === 2));
const devices = () => Object.entries(states()).filter(([, state]) => state === 'device').map(([id]) => id);

const avdName = (serial) => adb(serial, ['emu', 'avd', 'name']).split(/\r?\n/)[0].trim();

async function waitForBoot(serial, hasExited, minutes = 10) {
  const start = Date.now();
  let told = 0;
  while (Date.now() - start < minutes * 60_000 && !hasExited()) {
    const state = states()[serial] ?? 'görünmüyor';
    const booted = state === 'device' ? shell(serial, 'getprop sys.boot_completed', { timeout: 15_000 }) : '';
    if (booted === '1') {
      await sleep(6000);
      return true;
    }
    const seconds = Math.round((Date.now() - start) / 1000);
    if (seconds - told >= 30) {
      told = seconds;
      log(`   ${seconds} sn: adb durumu ${state}${state === 'device' ? `, açılış ${booted || 'sürüyor'}` : ''}`);
    }
    await sleep(2000);
  }
  return false;
}

/** Sanal telefonu açma yolları; ilki olmazsa sıradaki denenir. */
const WAYS = [
  { name: 'penceresiz', args: ['-no-window', '-gpu', 'auto'], minutes: 6 },
  { name: 'penceresiz, yazılımla çizim', args: ['-no-window', '-gpu', 'swiftshader_indirect'], minutes: 10 },
  { name: 'pencereli', args: [], minutes: 6 }
];

async function openAvd(name, own) {
  const open = devices().find((serial) => serial.startsWith('emulator-') && avdName(serial) === name);
  if (open) return { serial: open, close: async () => {} };
  const serial = `emulator-${PORT}`;
  for (const [i, way] of WAYS.entries()) {
    closeLeftovers();
    log(`   Açılıyor: ${way.name}`);
    const output = openSync(join(results, `${name}-emulator-${i + 1}.txt`), 'w');
    // Anlık görüntü ne okunur ne yazılır: sanal telefonun kayıtlı hâli değişmez.
    const child = spawn(
      emulatorPath,
      ['-avd', name, '-port', String(PORT), '-no-snapshot', '-no-boot-anim', '-no-audio', ...way.args],
      { stdio: ['ignore', output, output], detached: !win, env: own ? { ...process.env, ANDROID_AVD_HOME: avdHome } : process.env }
    );
    closeSync(output);
    let exited = false;
    child.on('exit', (code) => {
      exited = true;
      log(`   Sanal telefon kapandı (kod ${code})`);
    });
    child.on('error', (error) => {
      exited = true;
      log(`   Sanal telefon başlatılamadı: ${error.message}`);
    });
    const close = async () => {
      adb(serial, ['emu', 'kill'], { timeout: 15_000 });
      for (let n = 0; n < 30 && !exited; n++) await sleep(1000);
      if (!exited) kill(child.pid);
      closeLeftovers();
      await sleep(2000);
    };
    if (await waitForBoot(serial, () => exited, way.minutes)) return { serial, close };
    if (states()[serial] === 'device') writeFileSync(join(results, `${name}-acilamadi-${i + 1}.txt`), adb(serial, ['logcat', '-d', '-v', 'time', '-t', '4000']));
    await close();
  }
  return null;
}

function install(serial, emulator) {
  const base = join(android, 'app/build/outputs/apk');
  const apks = [join(base, 'debug/app-debug.apk'), join(base, 'androidTest/debug/app-debug-androidTest.apk')];
  for (const apk of apks) if (!existsSync(apk)) stop(`APK yok: ${apk}`);
  for (const apk of apks) {
    let out = adb(serial, ['install', '-r', '-t', apk], { timeout: 300_000 });
    if (/UPDATE_INCOMPATIBLE|VERSION_DOWNGRADE/.test(out)) {
      // Başka anahtarla imzalı kurulum duruyor. Sanal telefonda kaldırılır, gerçek telefonda asla.
      if (!emulator) stop('Telefonda uygulamanın başka imzalı hâli kurulu. Verilerin silinmesin diye durdum; denemek için önce sen kaldır.');
      adb(serial, ['uninstall', apk === apks[0] ? PKG : TEST_PKG]);
      out = adb(serial, ['install', '-r', '-t', apk], { timeout: 300_000 });
    }
    if (!/Success/.test(out)) return out.slice(-400);
  }
  return null;
}

// ---- Testler ------------------------------------------------------------------

/** "am instrument -r" çıktısından her testin sonucu. */
export function parseInstrument(text) {
  const tests = [];
  let current = {};
  let key = null;
  for (const line of text.split(/\r?\n/)) {
    const status = line.match(/^INSTRUMENTATION_STATUS: (\w+)=(.*)$/);
    const code = line.match(/^INSTRUMENTATION_STATUS_CODE: (-?\d+)/);
    if (status) {
      key = status[1];
      current[key] = status[2];
    } else if (code) {
      const c = Number(code[1]);
      if (c !== 1 && current.test) {
        const state = c === 0 ? 'gecti' : c === -3 || c === -4 ? 'atlandi' : 'kaldi';
        tests.push({ sinif: current.class?.split('.').pop(), test: current.test, durum: state, hata: state === 'kaldi' ? (current.stack ?? '').trim() : '' });
      }
      current = {};
      key = null;
    } else if (key && !line.startsWith('INSTRUMENTATION_')) {
      current[key] += `\n${line}`;
    }
  }
  // Sonuna kadar çalışan test en sonda INSTRUMENTATION_CODE yazar; yoksa telefon arada kapanmıştır.
  const crash = /Process crashed|INSTRUMENTATION_FAILED|shortMsg=/.test(text) || !/^INSTRUMENTATION_CODE:/m.test(text) ? text.slice(-1500) : null;
  return { tests, crash };
}

function setScreen(serial, screen) {
  shell(serial, screen.size ? `wm size ${screen.size}` : 'wm size reset');
  shell(serial, screen.density ? `wm density ${screen.density}` : 'wm density reset');
  shell(serial, `settings put system font_scale ${screen.font ?? 1.0}`);
}

function collect(serial, folder) {
  const tar = adb(serial, ['exec-out', `run-as ${PKG} tar -cf - -C files test-out`], { binary: true, timeout: 180_000 });
  if (!tar || tar.length < 1024) return [];
  const file = join(folder, 'cikti.tar');
  writeFileSync(file, tar);
  spawnSync('tar', ['-xf', 'cikti.tar', '--strip-components=1'], { cwd: folder });
  rmSync(file, { force: true });
  const notes = join(folder, 'olcumler.tsv');
  return existsSync(notes) ? readFileSync(notes, 'utf-8').trim().split(/\r?\n/).map((l) => l.split('\t')) : [];
}

async function testPhone(serial, label, emulator) {
  const info = {
    telefon: label,
    android: shell(serial, 'getprop ro.build.version.release'),
    api: shell(serial, 'getprop ro.build.version.sdk'),
    surum: shell(serial, 'getprop ro.build.fingerprint'),
    ekranlar: []
  };
  log(`\n== ${label}: Android ${info.android} (API ${info.api})`);
  if (emulator) shell(serial, 'settings put global verifier_verify_adb_installs 0');
  const failed = install(serial, emulator);
  if (failed) {
    info.hata = `Kurulamadı: ${failed}`;
    log(`   ${info.hata}`);
    return info;
  }
  const animations = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];
  for (const a of animations) shell(serial, `settings put global ${a} 0`);
  shell(serial, 'svc power stayon false; settings put system screen_off_timeout 600000');
  shell(serial, 'logcat -G 16M');
  if (emulator) {
    // Yeni açılan telefon açılış işleriyle doluyken "ekran kapandı" gibi haberler onlarca saniye gecikir.
    log('   Açılış işlerinin bitmesi bekleniyor');
    shell(serial, 'am wait-for-broadcast-barrier', { timeout: 150_000 });
  }

  const chosen = chosenTests();
  const wanted = emulator && !chosen ? value('ekran')?.split(',') : null;
  const screens = wanted ? SCREENS.filter((s) => wanted.includes(s.id)) : has('hizli') || chosen || !emulator ? SCREENS.slice(0, 1) : SCREENS;
  if (!screens.length) stop(`--ekran=${value('ekran')} diye bir ekran yok: ${SCREENS.map((s) => s.id).join(', ')}`);
  for (const screen of screens) {
    log(`   ${screen.name}`);
    const folder = join(results, label, screen.id);
    mkdirSync(folder, { recursive: true });
    if (emulator) setScreen(serial, screen);
    await sleep(2500);
    shell(serial, `run-as ${PKG} rm -rf files/test-out`);
    adb(serial, ['logcat', '-c']);
    const filter = chosen ? `-e class ${chosen}` : screen.tests === 'hepsi' ? `-e package ${PKG}` : `-e class ${VIEW_TESTS}`;
    const raw = shell(serial, `am instrument -w -r ${filter} ${TEST_PKG}/androidx.test.runner.AndroidJUnitRunner`, { timeout: 25 * 60_000 });
    writeFileSync(join(folder, 'ham-cikti.txt'), raw);
    const logcat = adb(serial, ['logcat', '-d', '-v', 'time', '-t', '6000']);
    writeFileSync(join(folder, 'logcat.txt'), logcat);
    const { tests, crash } = parseInstrument(raw);
    const notes = collect(serial, folder);
    for (const t of tests) log(`     ${t.durum === 'gecti' ? 'GEÇTİ ' : t.durum === 'kaldi' ? 'KALDI ' : 'ATLANDI'} ${t.test}${t.hata ? `: ${t.hata.split('\n')[0].slice(0, 160)}` : ''}`);
    if (crash) log('     ÇÖKTÜ: ayrıntı ham-cikti.txt ve logcat.txt içinde');
    info.ekranlar.push({ ekran: screen.name, klasor: `${label}/${screen.id}`, testler: tests, olcumler: notes, cokme: crash, uygulama_coktu: /FATAL EXCEPTION/.test(logcat) && logcat.includes(PKG) });
    const broken = crash || !tests.length || tests.some((t) => t.durum === 'kaldi');
    if (screen.tests === 'hepsi' && broken && screens.length > 1 && !has('hepsi')) {
      log('   Önce bunlar düzelmeli; öteki ekran boyutları bu sefer atlandı.');
      info.hata = 'Öteki ekran boyutları denenmedi';
      break;
    }
  }
  if (emulator) setScreen(serial, SCREENS[0]);
  for (const a of animations) shell(serial, `settings put global ${a} 1`);
  return info;
}

function summary(phones) {
  const lines = ['# APK telefon testi', '', `${new Date().toLocaleString('tr-TR')}`, ''];
  for (const phone of phones) {
    lines.push(`## ${phone.telefon}: Android ${phone.android ?? '?'} (API ${phone.api ?? '?'})`, '');
    if (phone.hata) lines.push(phone.hata, '');
    for (const s of phone.ekranlar ?? []) {
      const ok = s.testler.filter((t) => t.durum === 'gecti').length;
      lines.push(`### ${s.ekran}: ${ok}/${s.testler.length} geçti${s.cokme || s.uygulama_coktu ? ', ÇÖKME VAR' : ''}`, '');
      for (const t of s.testler.filter((x) => x.durum !== 'gecti')) lines.push(`- ${t.durum.toUpperCase()} \`${t.test}\`: ${t.hata.split('\n').slice(0, 12).join(' / ').slice(0, 900)}`);
      for (const [name, result] of s.olcumler) lines.push(`- ${name}: ${result}`);
      lines.push('');
    }
  }
  return lines.join('\n');
}

async function main() {
  if (has('liste')) {
    log(`Kurulu Android sürümleri: ${images().map((i) => i.api).join(', ') || 'yok'}\nAndroid Studio'daki sanal telefonlar: ${avds().join(', ') || 'yok'}\nBağlı olanlar: ${devices().join(', ') || 'yok'}`);
    return;
  }
  rmSync(results, { recursive: true, force: true });
  mkdirSync(results, { recursive: true });
  // Takılı kalmış eski bir test, derlemeyi de kilitler.
  if (closeLeftovers()) await sleep(10_000);
  if (!has('derleme-hazir')) await build();

  const phones = [];
  const save = () => {
    writeFileSync(join(results, 'ozet.json'), JSON.stringify(phones, null, 1));
    writeFileSync(join(results, 'ozet.md'), summary(phones));
  };
  if (has('telefon')) {
    const real = devices().filter((s) => !s.startsWith('emulator-'));
    if (!real.length) stop('USB ile bağlı telefon yok (USB hata ayıklama açık mı?).');
    for (const serial of real) {
      phones.push(await testPhone(serial, shell(serial, 'getprop ro.product.model').replace(/[^\w.-]+/g, '_'), false));
      save();
    }
  } else {
    log(`Emülatör: ${emulatorSays('-version').split(/\r?\n/)[0]}`);
    log(`Sanallaştırma: ${emulatorSays('-accel-check').replace(/\s+/g, ' ')}`);
    log(`Android Studio'daki sanal telefonlar: ${avds().join(', ') || 'yok'}`);
    const named = value('avd')?.split(',');
    const apis = value('api')?.split(',').map(Number);
    const installed = images();
    log(`Kurulu Android sürümleri: ${installed.map((i) => `${i.api} (${i.platform}, ${i.tag}${i.preview ? ', ön sürüm' : ''})`).join('; ') || 'yok'}`);
    const list = named ?? installed.filter((i) => (apis ? apis.includes(i.api) : i.api >= 35));
    if (!list.length) stop('Uygun Android sürümü kurulu değil. Android Studio > SDK Manager bölümünden Android 16 ve 17 sistem görüntüsü ekle.');
    for (const item of list) {
      const name = named ? item : makeAvd(item);
      log(`\n${name} açılıyor`);
      const phone = await openAvd(name, !named);
      if (!phone) phones.push({ telefon: name, hata: 'Sanal telefon açılamadı', ekranlar: [] });
      else {
        phones.push(await testPhone(phone.serial, name, true));
        await phone.close();
      }
      if (!named) rmSync(join(avdHome, `${name}.avd`), { recursive: true, force: true, maxRetries: 5, retryDelay: 2000 });
      save();
    }
  }
  save();
  const screens = phones.flatMap((p) => p.ekranlar ?? []);
  const tests = screens.flatMap((s) => s.testler);
  // Sanal telefon kapanırsa testler yarım kalır ya da hiç çalışmaz; bu başarı sayılmaz.
  const cut = screens.filter((s) => s.cokme || !s.testler.length);
  for (const s of cut) log(`YARIM KALDI: ${s.klasor}`);
  const bad = tests.filter((t) => t.durum === 'kaldi').length + phones.filter((p) => p.hata).length + cut.length;
  log(`\n${tests.length} testten ${tests.filter((t) => t.durum === 'gecti').length} tanesi geçti. Sonuçlar: test-sonuclari/ozet.md`);
  process.exitCode = bad ? 1 : 0;
}

// Windows'ta sürücü harfi bazen küçük yazılır (d:\ ve D:\).
if (process.argv[1]?.toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  await main();
  // Kapanmayan bir yardımcı süreç testi bekletmesin.
  process.exit();
}
