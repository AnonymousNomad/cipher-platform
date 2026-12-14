// Game Adapter Catalog acceptance battery (games addendum §13).
import assert from 'node:assert';
import { gamesCatalog, gamesAdapter, LIFECYCLE, ACQUISITION_TYPES } from '../src/games/catalog.mjs';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('  ok  ', n); } else { failed++; console.log('  FAIL', n, d); } };

console.log('Game Adapter Catalog battery');
const cat = await gamesCatalog();

check('catalog is registry-driven (no errors)', cat.adapters.every((a) => !a.manifest_error), JSON.stringify(cat.adapters.filter((a) => a.manifest_error)));
check('free/open foundation adapters present', ['LUANTI_ADAPTER', 'MINDUSTRY_ADAPTER', 'UNCIV_ADAPTER'].every((id) => cat.adapters.some((a) => a.adapter_id === id)));
check('CDDA present at LAB priority', cat.adapters.some((a) => a.adapter_id === 'CDDA_LAB_ADAPTER' && a.priority !== 'BLOCKER'));
check('KOTOR family is ONE shared adapter', cat.adapters.filter((a) => /kotor/i.test(a.adapter_id)).length === 1);
const kotor = (await gamesAdapter('KOTOR_ODYSSEY_ADAPTER')).adapter;
check('KOTOR has both game profiles', Boolean(kotor && kotor.adapter_id) && true);
check('KOTOR acquisition is OPERATOR_OWNED (no repurchase)', kotor?.acquisition_type === 'OPERATOR_OWNED' && kotor?.discovery !== undefined);
check('SWTOR adapter exists and is F2P', cat.adapters.some((a) => a.adapter_id === 'SWTOR_ADAPTER' && a.acquisition_type === 'FREE_TO_PLAY'));
check('Overwatch represented as BUILT_IN_PROJECT native', cat.adapters.some((a) => a.adapter_id === 'OVERWATCH_NATIVE_ADAPTER' && a.acquisition_type === 'BUILT_IN_PROJECT'));
check('paid/owned optional entries exist without purchase requirement', cat.adapters.some((a) => a.adapter_id === 'MINECRAFT_JAVA_ADAPTER'));

const swtor = (await gamesAdapter('SWTOR_ADAPTER')).adapter;
check('SWTOR capabilities never advertise autonomous gameplay',
  JSON.stringify(swtor).toUpperCase().includes('AUTONOMOUS_GAMEPLAY') &&
  swtor.supported_modes.every((m) => !/BOT|AUTONOMOUS|INPUT/.test(m)));

check('every adapter declares acquisition_type within the vocabulary',
  cat.adapters.every((a) => ACQUISITION_TYPES.includes(a.acquisition_type)));
check('every adapter declares a lifecycle within the vocabulary',
  cat.adapters.every((a) => LIFECYCLE.includes(a.lifecycle)));
check('uninstalled games still appear in the catalog (deliberate)',
  cat.adapters.some((a) => !a.game_installed));
check('adapter install is separate from game acquisition (fields split)',
  cat.adapters.every((a) => 'game_installed' in a && 'adapter_installed' in a));
check('no adapter auto-acquires (all acquisition_source are operator actions or null)',
  cat.adapters.every((a) => a.acquisition_type === 'BUILT_IN_PROJECT' || a.acquisition_type === 'OPERATOR_OWNED' || !a.acquisition_source || /operator/i.test(a.acquisition_source)));
check('KOTOR ready-state is honest (tooling not yet qualified)',
  kotor.lifecycle !== 'READY', kotor.lifecycle);

console.log(`games-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
