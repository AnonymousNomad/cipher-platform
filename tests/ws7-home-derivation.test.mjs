// WS-7 item 1: default Cipher home derivation with a stubbed filesystem.
// Never touches the live home; the isolation preload supplies CIPHER_HOME.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { deriveCipherHome } from '../src/config.mjs';

const E_DRIVE = 'E:' + path.sep;
const E_HOME = E_DRIVE + 'CipherHome';
const LOCAL = path.join('C:' + path.sep, 'Users', 'tester', 'AppData', 'Local');
const LOCAL_HOME = path.join(LOCAL, 'Cipher');

test('explicit CIPHER_HOME always wins', () => {
  const home = deriveCipherHome({
    env: { CIPHER_HOME: path.join(LOCAL, 'explicit') },
    existsSync: () => true,
    isWritable: () => true,
  });
  assert.equal(home, path.join(LOCAL, 'explicit'));
});

test('E: present and writable -> the original machine default is unchanged', () => {
  const home = deriveCipherHome({
    env: { LOCALAPPDATA: LOCAL },
    existsSync: (p) => p === E_DRIVE || p === E_HOME,
    isWritable: (p) => p === E_HOME,
  });
  assert.equal(home, E_HOME);
});

test('E: absent -> %LOCALAPPDATA%\\Cipher', () => {
  const home = deriveCipherHome({
    env: { LOCALAPPDATA: LOCAL },
    existsSync: (p) => p === LOCAL,
    isWritable: (p) => p === LOCAL_HOME,
  });
  assert.equal(home, LOCAL_HOME);
});

test('E: present but not writable falls back to %LOCALAPPDATA%\\Cipher', () => {
  const home = deriveCipherHome({
    env: { LOCALAPPDATA: LOCAL },
    existsSync: () => true,
    isWritable: (p) => p === LOCAL_HOME,
  });
  assert.equal(home, LOCAL_HOME);
});

test('neither candidate writable -> named CIPHER_HOME_UNAVAILABLE error', () => {
  assert.throws(
    () => deriveCipherHome({
      env: { LOCALAPPDATA: LOCAL },
      existsSync: () => false,
      isWritable: () => false,
    }),
    (err) => err.code === 'CIPHER_HOME_UNAVAILABLE' && /CIPHER_HOME_UNAVAILABLE/.test(err.message),
  );
});
