import { handleMessage } from '../src/router.mjs';
const chat = await handleMessage('what apps are open');
console.log('intent :', chat?.intent);
console.log('state  :', chat?.state);
console.log('tool   :', chat?.tool);
console.log('reply  :\n' + String(chat?.reply||''));
const win = chat?.data?.windows ?? [];
console.log('live_windows:', win.filter(w=>/edge|opencode/i.test(String(w.process))).map(w=>`${w.process}:${w.pid}`).join(', '));

