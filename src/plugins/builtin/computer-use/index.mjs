// PLUGIN: computer-use
//
// ADVERTISES the computer-use capability surface the platform already carries.
// It is not a desktop driver and grants nothing: every computer_* capability
// is executed by the platform (workstation registry, authority classes 0/1),
// never by this plugin. The four-edge overlay/banner is rendered by the
// platform on computer_* calls when the overlay host is enabled; this
// plugin's verified behaviour is the capability list below and that it takes
// no desktop action itself.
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
    drives_desktop: false,
    capabilities: [
      'computer_desktop_state', 'computer_display_list', 'computer_window_list', 'computer_app_list', 'computer_app_state', 'computer_verify_state',
      'computer_click', 'computer_type', 'computer_key', 'computer_scroll', 'computer_drag',
      'computer_window_set_frame', 'computer_app_launch', 'computer_app_activate', 'computer_batch',
    ],
    overlay: 'rendered by the platform on computer_* calls: neon hot-pink four-edge pulse + banner: "Cipher is using your computer"',
    note: 'Computer use is a platform capability (workstation registry, authority classes 0/1); this plugin only advertises the surface and does not drive the desktop itself.',
    action: req && req.action ? String(req.action) : 'list',
  };
  process.stdout.write(JSON.stringify(out) + '\n');
});
