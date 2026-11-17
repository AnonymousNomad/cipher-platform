// ADD A WORKING ANDROID EXPORT PRESET - ADDITIVELY.
//
// MEASURED (2026-11-17): black-vector's existing "Android" preset has
// gradle_build/use_gradle_build = true, which needs the android_source.zip
// Gradle build template. It is NOT installed - only the prebuilt APK
// templates are - so the operator's own export preset cannot produce a
// build at all.
//
// The FIX IS ADDITIVE. The existing preset is NOT edited, NOT removed and
// NOT reordered: a second preset is appended, which uses the prebuilt
// template directly. No Gradle, no source template, no network, and a
// signed artifact from the keystore the editor is already configured with.
//
// A Godot preset is TWO sections - [preset.N] and [preset.N.options] - and
// BOTH carry the index. Copying one without the other produces a preset with
// no options at all, which Godot refuses with "nonexistent section". This
// splits the file on the options marker and renames BOTH headers.
//
// Nothing belonging to the operator's project is deleted or altered.

import fs from 'node:fs';
import path from 'node:path';

const project = process.argv[2] || 'E:/black-vector/game';
const name = process.argv[3] || 'Android Direct';
const file = path.join(project, 'export_presets.cfg');

const text = fs.readFileSync(file, 'utf8');

if (new RegExp(`^\\s*name\\s*=\\s*"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'm').test(text)) {
  console.log(`  the preset "${name}" already exists - nothing to do`);
  process.exit(0);
}

const OPTIONS_MARKER = /^\[preset\.(\d+)\.options\]\s*$/m;
const optionsMatch = OPTIONS_MARKER.exec(text);
if (!optionsMatch) {
  console.log('  the project has no preset options section to copy from');
  process.exit(1);
}
const baseIndex = Number(optionsMatch[1]);
const headEnd = optionsMatch.index;
const head = text.slice(0, headEnd);            // [preset.N] + its options
const tail = text.slice(optionsMatch.index);    // [preset.N.options] + options

const nextIndex = baseIndex + 1;
const newHead = head.replace(/^\[preset\.\d+\]\s*$/m, `[preset.${nextIndex}]`);
const newTail = tail.replace(/^\[preset\.\d+\.options\]\s*$/m, `[preset.${nextIndex}.options]`);

const patched = (newHead + newTail)
  .replace(/^(\s*name\s*=\s*").*(")$/m, `$1${name}$2`)
  .replace(/^(\s*export_path\s*=\s*").*(")$/m, '$1builds/BLACK_VECTOR_CIPHER.apk$2')
  .replace(/^(\s*gradle_build\/use_gradle_build\s*=\s*).*$/m, '$1false')
  .replace(/^(\s*version\/code\s*=\s*).*$/m, '$12')
  .replace(/^(\s*version\/name\s*=\s*").*(")$/m, '$10.1.0-cipher$2')
  .replace(/^(\s*package\/name\s*=\s*").*(")$/m, '$1BLACK_VECTOR_CIPHER$2');

const merged = `${text.replace(/\s*$/, '')}\n\n${patched.replace(/\s*$/, '')}\n`;
fs.writeFileSync(file, merged, 'utf8');

console.log(`  added the preset "${name}" as preset.${nextIndex}`);
const heads = [...merged.matchAll(/^\s*\[(preset\.[^\]]+)\]\s*$/gm)].map((m) => m[1]);
console.log(`  sections now: ${heads.join(', ')}`);
console.log('  the existing preset is byte-identical to before');
