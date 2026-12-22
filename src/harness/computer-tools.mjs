// THE CLOUD COMPUTER USE TOOL GROUP.
//
// A cloud model may drive the desktop - through the PRODUCT'S OWN BUS, under
// the SAME gates as the local model. This file declares the tools the seam
// offers; it does NOT implement them. The execution path is the workstation
// capability bus (src/workstation/index.mjs), so the assignment gate, the
// Authority gate and the receipt ledger all still apply. The cloud tier gets
// no wider envelope than the local one.
//
// The ARGUMENT SCHEMAS ARE DECLARED HERE, next to the tool, because a model
// that cannot see what a capability needs will call it wrong. Each schema
// names the arguments the product's own implementation reads.

export const COMPUTER_TOOLS_SCHEMA = 'cipher-harness-computer-tools/1';

// THE CAPABILITY CLASS IS THE HARNESS'S OWN VOCABULARY. A GUI read is an
// 'observe' (the machine is observed, not changed) and a GUI action is a
// 'write-process' (the machine is changed), so the DEFAULT_POLICY_BY_CLASS
// matrix governs a cloud-driven click exactly as it governs a local one.
function tool(id, capability_class, description, arguments_) {
  return {
    id,
    capability_class,
    execution: 'local',
    binding: { kind: 'capability', name: id },
    egress: 'none',
    description,
    arguments: arguments_,
  };
}

const X = { type: 'number', description: 'Screen X in pixels' };
const Y = { type: 'number', description: 'Screen Y in pixels' };

export const COMPUTER_TOOLS = [
  tool('computer_desktop_state', 'observe',
    'Capture the whole desktop as a screenshot and report its real state.',
    { type: 'object', properties: {}, required: [] }),
  tool('computer_display_list', 'observe',
    'List the connected displays with their bounds, work area and scale.',
    { type: 'object', properties: {}, required: [] }),
  tool('computer_window_list', 'observe',
    'List the visible top-level windows with their handles and bounds.',
    { type: 'object', properties: {}, required: [] }),
  tool('computer_app_list', 'observe',
    'List the applications with a visible main window.',
    { type: 'object', properties: {}, required: [] }),
  tool('computer_app_state', 'observe',
    'Read one window structured: its bounds plus its interactive controls with screen rectangles. Click the centre of a control rectangle to target it exactly instead of guessing pixels.',
    { type: 'object', properties: { pid: { type: 'number', description: 'Window process id (computer_app_launch / computer_app_list return it)' }, title: { type: 'string', description: 'Window title to match' } }, required: [] }),
  tool('computer_verify_state', 'observe',
    'Poll until a window with the given title appears, and report whether it did.',
    { type: 'object', properties: { title: { type: 'string', description: 'Window title to wait for' }, timeoutMs: { type: 'number', description: 'How long to wait in milliseconds' } }, required: ['title'] }),
  tool('computer_app_launch', 'write-process',
    'Launch a desktop application by its executable path.',
    { type: 'object', properties: { path: { type: 'string', description: 'Full path of the executable to launch' }, args: { type: 'string', description: 'Optional command line arguments' } }, required: ['path'] }),
  tool('computer_app_activate', 'write-process',
    'Bring a window to the foreground. Prefer pid - it is what computer_app_launch returns. Waits briefly for the window to appear.',
    { type: 'object', properties: { pid: { type: 'number', description: 'Process id of the window (from computer_app_launch)' }, hwnd: { type: 'number', description: 'Window handle' }, title: { type: 'string', description: 'Window title to match' } }, required: [] }),
  tool('computer_click', 'write-process',
    'Click at a screen position.',
    { type: 'object', properties: { x: X, y: Y, button: { type: 'string', description: 'left, right or middle' }, count: { type: 'number', description: 'How many clicks' } }, required: ['x', 'y'] }),
  tool('computer_type', 'write-process',
    'Type text into the focused control.',
    { type: 'object', properties: { text: { type: 'string', description: 'The exact text to type' } }, required: ['text'] }),
  tool('computer_key', 'write-process',
    'Press a key or a chord, for example ctrl+l or enter. Model vocabulary is normalized: meta/cmd/super become win, arrowup becomes up.',
    { type: 'object', properties: { keys: { type: 'string', description: 'Key or chord, plus-separated' } }, required: ['keys'] }),
  tool('computer_scroll', 'write-process',
    'Scroll the wheel at a screen position.',
    { type: 'object', properties: { x: X, y: Y, delta: { type: 'number', description: 'Wheel notches; negative scrolls down' } }, required: ['x', 'y'] }),
  tool('computer_drag', 'write-process',
    'Drag from one screen position to another.',
    { type: 'object', properties: { x1: X, y1: Y, x2: X, y2: Y, steps: { type: 'number', description: 'Intermediate moves' } }, required: ['x1', 'y1', 'x2', 'y2'] }),
  tool('computer_window_set_frame', 'write-process',
    'Move or resize a window by its handle.',
    { type: 'object', properties: { hwnd: { type: 'number', description: 'Window handle' }, x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } }, required: ['hwnd'] }),
];

const BY_ID = new Map(COMPUTER_TOOLS.map((t) => [t.id, t]));

export function computerToolFor(id) {
  return BY_ID.has(String(id || '')) ? BY_ID.get(String(id)) : null;
}

export function isComputerTool(id) {
  return BY_ID.has(String(id || ''));
}
