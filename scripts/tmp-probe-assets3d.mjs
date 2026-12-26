import { assets3dState, generateAsset3D } from 'file:///E:/pc-manager/src/assets3d/routes.mjs';
const st = await assets3dState();
console.log(JSON.stringify({ ready: st.ready, components: st.components, refusals: st.refusals }, null, 1));
