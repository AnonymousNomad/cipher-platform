// Baseline shim: the archived pre-fix supervisor resolves its
// `./covert-client.mjs` import from ITS OWN tree. Re-export the live client
// RELATIVE to this file, so the archived tree stays self-contained and no
// absolute repository path is ever hardcoded into it.
//
// This file sits one directory DEEPER than ../config.mjs: it is at
// tests/_fixtures/supervisor-baseline/src/engine/, so it climbs five levels
// back to the repository root.
export * from '../../../../../src/engine/covert-client.mjs';
