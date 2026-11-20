// COMPANION v0.2.1 BUILD - toolchain-direct (aapt2 36.0.0, javac 17, D8, apksigner).
// Same steps as v0.1.0/v0.2.0 (BUILD_RECORD-20261119.md); the v0.2.0 keystore
// password was never persisted (correct discipline, operationally lost), so
// v0.2.1 signs with a FRESH generated key: C:/CipherProtect/companion-build/
// v021.keystore, password in v021.pass (path reference only - never printed).
// A signature change means the old build must be UNINSTALLED before install.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const BT = 'E:/Android/Sdk/build-tools/36.0.0';
const AJ = 'E:/Android/Sdk/platforms/android-36/android.jar';
const JDK = 'C:/Program Files/Microsoft/jdk-17.0.20.101-hotspot';
const SRC = 'E:/pc-manager/android/companion';
const OUT = 'C:/CipherProtect/companion-build';
const KEY = OUT + '/v021.keystore';
const PASS = OUT + '/v021.pass';
const APK = 'C:/CipherProtect/companion-fieldunit-v0.2.1.apk';

const RUNENV = { ...process.env, JAVA_HOME: JDK, PATH: `${JDK}\\bin;${process.env.PATH || ''}` };
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: RUNENV, ...opts });
  if (r.status !== 0) {
    // NEVER echo secrets: scrub the value after every -pass style flag.
    const scrubbed = args.map(a => String(a).replace(/^(--ks-pass|--key-pass|pass:).*$/, '$1<redacted>')).join(' ');
    console.error(`FAILED: ${cmd} ${scrubbed.slice(0, 160)}`);
    console.error((r.stderr || r.stdout || '').slice(0, 1200));
    process.exit(1);
  }
  return r;
};

// 0. The signing identity: fresh key, machine-generated password on disk.
if (!fs.existsSync(KEY)) {
  fs.writeFileSync(PASS, crypto.randomBytes(24).toString('base64url'), { mode: 0o600 });
  const pass = fs.readFileSync(PASS, 'utf8').trim();
  run(path.join(JDK, 'bin', 'keytool.exe'), [
    '-genkeypair', '-keystore', KEY, '-alias', 'cipher-fieldunit',
    '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10950',
    '-storepass', pass, '-keypass', pass,
    '-dname', 'CN=Cipher Field Unit, O=Nomadic Labs',
  ]);
  console.log('fresh keystore written:', KEY);
}

fs.mkdirSync(OUT + '/classes', { recursive: true });
fs.mkdirSync(OUT + '/dex', { recursive: true });

// 1. aapt2 compile + link (assets bundled with -A).
run(`${BT}/aapt2.exe`, ['compile', '--dir', `${SRC}/res`, '-o', `${OUT}/res.zip`]);
run(`${BT}/aapt2.exe`, ['link', '-o', `${OUT}/base.apk`, '-I', AJ, '--manifest', `${SRC}/AndroidManifest.xml`,
  '-A', `${SRC}/assets`, `${OUT}/res.zip`, '--auto-add-overlay',
  '--min-sdk-version', '24', '--target-sdk-version', '34']);

// 2. javac 17 against android.jar.
run(path.join(JDK, 'bin', 'javac.exe'), ['-source', '17', '-target', '17', '-classpath', AJ,
  '-d', `${OUT}/classes`, `${SRC}/src/com/cipher/fieldunit/MainActivity.java`]);

// 3. D8 -> classes.dex. The bat is invoked through cmd with cwd at the build
// dir and relative paths - the invocation proven to work on this machine.
const d8 = spawnSync('cmd.exe', ['/c', `${BT}\\d8.bat`, '--min-api', '24', '--output', 'dex',
  ...fs.readdirSync(OUT + '/classes', { recursive: true }).filter(f => f.endsWith('.class')).map(f => `classes/${f.replaceAll('\\', '/')}`)],
  { encoding: 'utf8', cwd: OUT, env: RUNENV });
if (d8.status !== 0) {
  console.error('FAILED: d8');
  console.error((d8.stderr || d8.stdout || '').slice(0, 1200));
  process.exit(1);
}

// 4. Inject classes.dex into the APK (no zip.exe on this machine - the JDK's
// own jar tool updates the archive; zipalign runs after, so alignment holds).
const base = `${OUT}/base.apk`;
run(path.join(JDK, 'bin', 'jar.exe'), ['--update', '--file', base, '-C', `${OUT}/dex`, 'classes.dex']);

// 5. zipalign + sign (v2 signature; install-ready). The .bat tools are
// invoked through cmd.exe with cwd at the build dir - the proven invocation
// on this machine (direct spawnSync of a .bat fails silently here).
run(`${BT}/zipalign.exe`, ['-f', '-p', '4', base, `${OUT}/aligned.apk`]);
const pass = fs.readFileSync(PASS, 'utf8').trim();
const sign = spawnSync('cmd.exe', ['/c', `${BT}\\apksigner.bat`, 'sign', '--ks', 'v021.keystore',
  '--ks-key-alias', 'cipher-fieldunit', '--ks-pass', `pass:${pass}`, '--out', 'signed.apk', 'aligned.apk'],
  { encoding: 'utf8', cwd: OUT, env: RUNENV });
if (sign.status !== 0) {
  console.error('FAILED: apksigner');
  console.error((sign.stderr || sign.stdout || '').slice(0, 800));
  process.exit(1);
}
fs.copyFileSync(`${OUT}/signed.apk`, APK);

const bytes = fs.statSync(APK).size;
console.log('SIGNED:', APK, bytes, 'bytes');
