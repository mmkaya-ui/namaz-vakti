// Gradle'ı doğru Java ile çalıştırır. Telefon testi ve yayın betiği ortak kullanır.
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const win = process.platform === 'win32';
const android = join(dirname(fileURLToPath(import.meta.url)), '..', 'android');

/** Komutu çalıştırır; çıktısını hem pencereye hem (verildiyse) dosyaya yazar. Başarılıysa true döner. */
export function run(command, args, { cwd, env = {}, logFile, quiet = false } = {}) {
  return new Promise((resolve) => {
    const options = { cwd, env: { ...process.env, ...env }, stdio: ['inherit', 'pipe', 'pipe'] };
    // Windows'ta tırnak yalnızca tam yola konur: PATH'ten bulunan "npm" tırnaklıyken kendi dosyalarını yanlış klasörde arar.
    const child = win ? spawn([/[\\/ ]/.test(command) ? `"${command}"` : command, ...args].join(' '), { ...options, shell: true }) : spawn(command, args, options);
    const file = logFile ? createWriteStream(logFile, { flags: 'a' }) : null;
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk) => {
        if (!quiet) process.stdout.write(chunk);
        file?.write(chunk);
      });
    }
    child.on('error', () => resolve(false));
    child.on('close', (code) => {
      file?.end();
      resolve(code === 0);
    });
  });
}

/** Denenecek Java kurulumları: önce Android Studio'nun bu projede kullandığı, sonra Java 17-19 olanlar. */
function javaHomes() {
  const homes = [];
  const config = join(android, '.gradle', 'config.properties');
  if (existsSync(config)) {
    const used = readFileSync(config, 'utf-8').match(/^java\.home=(.+)$/m)?.[1];
    if (used) homes.push(used.trim().replace(/\\(.)/g, '$1'));
  }
  const major = (home) => {
    const java = join(home, 'bin', win ? 'java.exe' : 'java');
    if (!existsSync(java)) return 0;
    const out = spawnSync(java, ['-version'], { encoding: 'utf-8' });
    return Number(`${out.stderr}${out.stdout}`.match(/version "(?:1\.)?(\d+)/)?.[1] ?? 0);
  };
  const inside = (folder) => (existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name)) : []);
  const installed = [
    process.env.JAVA_HOME,
    ...inside(join(homedir(), '.gradle/jdks')),
    ...inside(join(homedir(), '.jdks')),
    ...['Java', 'Eclipse Adoptium', 'Microsoft', 'Amazon Corretto', 'Zulu', 'Android'].flatMap((name) => inside(join('C:/Program Files', name))),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home'
  ].filter(Boolean);
  for (const home of installed.flatMap((path) => [path, join(path, 'jbr')])) {
    const version = major(home);
    if (version >= 17 && version <= 19) homes.push(home);
  }
  return [...new Set(homes)].filter((home) => existsSync(home));
}

/** Gradle görevlerini çalıştırır. Önce, projeyi açabilen ilk Java aranır. */
export async function gradle(tasks, { env = {}, logFile } = {}) {
  const command = join(android, win ? 'gradlew.bat' : 'gradlew');
  let java = {};
  for (const home of javaHomes()) {
    if (await run(command, ['-q', 'help'], { cwd: android, env: { JAVA_HOME: home }, logFile, quiet: true })) {
      java = { JAVA_HOME: home };
      break;
    }
  }
  return run(command, [...tasks, '--console=plain'], { cwd: android, env: { ...java, ...env }, logFile });
}
