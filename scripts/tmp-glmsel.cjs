const fs=require('fs');
const sel=JSON.parse(fs.readFileSync('E:/CipherHome/state/model-roster.json','utf8'));
console.log('selected_tier:', sel.selected_tier);
try{const c=JSON.parse(fs.readFileSync('E:/CipherHome/state/model-identity-cache.json','utf8'));console.log('identity cache keys:', Object.keys(c.entries||{}).map(k=>k.split(/[\\/]/).pop()).join(', '));}catch(e){console.log('no cache')}
