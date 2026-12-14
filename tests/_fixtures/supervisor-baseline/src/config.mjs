// Baseline shim: the archived pre-fix supervisor resolves its `../config.mjs`
// import from ITS OWN tree. Re-export the live config RELATIVE to this file,
// so the archived tree stays self-contained and no absolute repository path is
// ever hardcoded into it.
export * from '../../../../src/config.mjs';
