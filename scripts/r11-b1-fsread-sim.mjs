process.env.CIPHER_HOME = 'E:/CipherHome';
const { invoke } = await import('file:///E:/pc-manager/src/workstation/index.mjs');
const r = await invoke('fs_read', { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt' });
const inv = r;
const base = { ok: inv?.ok === true, name: inv?.name ?? null, error: inv?.error ?? null, authority: inv?.authority ?? null, assignment: inv?.assignment ?? null, verification: inv?.verification ?? null, receipt_id: inv?.receipt_id ?? null, timing_ms: inv?.timing_ms ?? null };
let serialized = '';
try { serialized = JSON.stringify({ ...base, result: inv?.result }); } catch { serialized = 'NOT_SERIALIZABLE'; }
const hasToken = serialized.includes('OTTER-5521');
const resultKeys = inv && inv.result && typeof inv.result === 'object' ? Object.keys(inv.result) : null;
console.log(JSON.stringify({ envelopeOk: inv?.ok, resultKeys, resultSample: inv?.result ? JSON.stringify(inv.result).slice(0, 500) : null, serializedLen: serialized.length, hasTokenInSerialized: hasToken }));
