# STRAY CROSSOVER AUDIT - 2026-11-20 morning

Scope: the stray model session the operator stopped (suspected touches to the
Discord bridge + cipher platform). Three read-only audits (Explore agents).

## Verdict: NO DAMAGE - one dormant additive feature

1. CipherDiscordBridge (LANE 2): HEAD unchanged 8909ac5, zero tracked files
   modified/deleted. The stray session added 6 NEW dormant files - a "Q-27"
   Discord persona feature: config.q27.json ("enabled": false, loopback-only
   engine URLs, credential PATH reference only - no secret material), persona
   + config validator + engine module + contrast script + contract tests.
   Not wired into tracked code (src/main.mjs untouched). Disposition: KEEP
   DORMANT (disabled, harmless, no credential exposure) - quarantine only on
   operator word. Runtime log/pid rewritten by a bridge restart (gitignored).
2. pc-manager: HEAD 68c2e9a, full commit chain intact blob-verified
   (0930a79/8ad30e8/420b84d/9b544cd/48feabe/hygiene), nextgen branch bec968e
   verified, delegation lane byte-identical, zero stray modifications to
   tracked source. Only uncommitted: chat-live.html/js (this session's WIP,
   committed as 7f6a4f0).
3. Model artifacts: both GGUFs byte-exact on disk (Omni 1,099,630,080 B;
   distill 1,563,669,920 B).

## Q-27 note for the operator
The dormant feature is a Discord persona experiment (Chopper/Sheldon voices,
privacy boundaries enforced in its validator, 520-char output ceiling, mention
required, bot-rejection). If you want it removed: the 6 files are
src/q27-persona.mjs, src/q27-config.mjs, src/q27-engine.mjs,
test/q27-persona-contract.test.mjs, config.q27.json,
scripts/verify-q27-contrast.mjs (all untracked additions in the bridge repo).
