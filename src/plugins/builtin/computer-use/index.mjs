// PLUGIN: computer-use
//
// Reports the computer-use capability surface the platform already carries.
// It never drives the desktop itself: every computer_* capability runs through
// the workstation registry under the authority ledger, and every call raises
// the neon hot-pink four-edge operator overlay ("Cipher is using your computer").
//
// Input  (stdin): one JSON object (optional { action: "list" })
// Output (stdout): one JSON object.

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { input += c; });
process.stdin.on('end', () => {
  let req = {};
  try { req = JSON.parse(input || '{}'); } catch { /* default */ }
  const out = {
    ok: true,
    plugin: 'computer-use',
    capabilities: [
      'computer_desktop_state', 'computer_display_list', 'computer_window_list', 'computer_app_list', 'computer_app_state', 'computer_verify_state',
      'computer_click', 'computer_type', 'computer_key', 'computer_scroll', 'computer_drag',
      'computer_window_set_frame', 'computer_app_launch', 'computer_app_activate', 'computer_batch',
    ],
    overlay: 'neon hot-pink four-edge pulse + banner: "Cipher is using your computer"',
    note: 'Computer use is a platform capability (workstation registry, authority classes 0/1); this plugin advertises its surface.',
    action: req && req.action ? String(req.action) : 'list',
  };
  process.stdout.write(JSON.stringify(out) + '\n');
});
