// İmzalı APK'yı yayına hazırlar.
//   npm run android:publish             Android Studio'da üretilmiş APK'yı kullanır
//   npm run android:publish -- --derle  APK'yı önce kendisi üretir (yayin-apk.bat bunu çalıştırır)
// version.json en son yazılır. Yoksa uygulama, henüz olmayan bir sürüme güncellenmeye çalışırdı.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { gradle as runGradle, run } from './gradle.mjs';

const root = process.env.NAMAZ_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => {
  console.error(`\nDURDU: ${message}\n`);
  process.exit(1);
};
const json = (path) => JSON.parse(readFileSync(path, 'utf-8'));

const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf-8');
const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)?.[1]);
const versionName = gradle.match(/versionName\s+"([^"]+)"/)?.[1];
const webVersion = json(join(root, 'package.json')).version;
if (!versionCode || !versionName) fail('android/app/build.gradle içinde sürüm bulunamadı.');
if (webVersion !== versionName) {
  fail(`Sürümler farklı: package.json ${webVersion}, build.gradle ${versionName}. İkisini aynı yap.`);
}

/** Şifreyi ekrana yazmadan sorar; hiçbir yere kaydetmez. */
function askPassword() {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question('İmza şifresi (yazarken görünmez): ', (answer) => {
      rl.close();
      console.log();
      resolve(answer);
    });
    rl._writeToOutput = () => {};
  });
}

if (process.argv.includes('--derle')) {
  const env = {};
  if (!existsSync(join(root, 'android/keystore.properties')) && !process.env.NAMAZ_KEYSTORE_PASSWORD) {
    env.NAMAZ_KEYSTORE_PASSWORD = await askPassword();
    if (!env.NAMAZ_KEYSTORE_PASSWORD) fail('Şifre boş.');
  }
  console.log('Web ekranı ve yayın APK\'sı derleniyor...');
  if (!(await run('npm', ['run', 'android:test:hazirla'], { cwd: root }))) fail('Web ekranı derlenemedi. Hata yukarıda.');
  if (!(await runGradle([':app:assembleRelease'], { env }))) fail('APK üretilemedi. Hata yukarıda; şifre yanlışsa "keystore password was incorrect" yazar.');
}

// Gradle komutu ilk klasöre, Android Studio'nun "Generate Signed APK" menüsü ikincisine yazar.
const folder = ['android/app/build/outputs/apk/release', 'android/app/release']
  .map((path) => join(root, path))
  .find((path) => existsSync(join(path, 'app-release.apk')));
if (!folder) {
  fail("app-release.apk bulunamadı. Önce Android Studio'da release APK üret (imza şifresi: android/keystore.properties).");
}
const apkPath = join(folder, 'app-release.apk');
const apk = readFileSync(apkPath);
if (!apk.includes('APK Sig Block 42')) fail('APK imzalı değil; telefonlar bunu güncelleme olarak kurmaz.');

const metadata = join(folder, 'output-metadata.json');
if (existsSync(metadata)) {
  const built = json(metadata).elements?.[0]?.versionCode;
  if (built !== versionCode) {
    fail(`Bu APK eski: içindeki sürüm kodu ${built}, beklenen ${versionCode}. APK'yı yeniden üret.`);
  }
}

const published = join(root, 'public/downloads/version.json');
const previous = existsSync(published) ? json(published) : {};
if (previous.versionCode >= versionCode) {
  console.warn(`UYARI: yayındaki sürüm kodu ${previous.versionCode}. Telefonlar ${versionCode} için güncelleme göstermez.`);
}

for (const target of ['public/downloads', 'release']) {
  mkdirSync(join(root, target), { recursive: true });
  copyFileSync(apkPath, join(root, target, 'namaz-ve-zikir.apk'));
}
writeFileSync(
  published,
  `${JSON.stringify(
    {
      version: versionName,
      versionCode,
      apkUrl: previous.apkUrl ?? 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk',
      notes: json(join(root, 'scripts/release-notes.json'))
    },
    null,
    2
  )}\n`
);
console.log(`Hazır: ${versionName} (${versionCode}), ${(apk.length / 1048576).toFixed(1)} MB. Siteyi yayınlayınca telefonlar güncellemeyi görür.`);
