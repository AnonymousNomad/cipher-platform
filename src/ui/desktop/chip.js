// chip.js -- the capability chip, RESTORED from the owner-accepted v05 bundle
// (C:\CipherProtect\ui-design-deepseek\v05\chip.js) and EXTENDED with live
// spokes.
//
// THE THREE RINGS are the owner-accepted design:
//   Ring 1 (outer) authority-class bands, proportional to the registry.
//   Ring 2 (mid)   the tool bus: each tool lit when mounted.
//   Ring 3 (inner) the loaded model as a disc; the model name in the core.
//
// THE SPOKES are the live layer the operator asked for: a ring of tick marks
// radiating outward. One spoke lights when a tool actually RUNS - from the
// daemon's tool.execution trace events, never from a poll. A spoke that is
// not lit stays dim steel, never invisible, so the instrument never looks
// broken when idle.
//
// EVERY ARC IS TRACEABLE. The instrument never claims a quantity the data
// does not have, and a refused probe is written on the chip rather than
// swallowed into a zero.

const NS = 'http://www.w3.org/2000/svg';
const SIZE = 168;
const CX = 84;
const CY = 84;
const R_SPOKE_IN = 74;
const R_SPOKE_OUT = 82;
const R_CAP = 63;
const R_TOOL = 49;
const R_MODEL = 33;

const CLASS_HUE = [
  'var(--arctic)',
  'var(--ice)',
  'var(--sapphire)',
  'var(--now)',
  'var(--fault)',
];

const SPOKE_COUNT = 16;

function svgEl(name, attrs) {
  const n = document.createElementNS(NS, name);
  if (attrs) for (const k of Object.keys(attrs)) n.setAttribute(k, String(attrs[k]));
  return n;
}

function polar(radius, index, total) {
  const a = (index / total) * Math.PI * 2 - Math.PI / 2;
  return [CX + radius * Math.cos(a), CY + radius * Math.sin(a)];
}

function arcPath(radius, index, total, sweep) {
  const p1 = polar(radius, index, total);
  const p2 = polar(radius, index + sweep, total);
  const large = sweep > 0.5 ? 1 : 0;
  return 'M ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2)
    + ' A ' + radius + ' ' + radius + ' 0 ' + large + ' 1 '
    + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2);
}

export class CapabilityChip {
  constructor(host) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'chip';

    this.svg = svgEl('svg', { viewBox: '0 0 ' + SIZE + ' ' + SIZE });
    this.svg.setAttribute('class', 'chip-svg');

    this.ringSpoke = svgEl('g', { class: 'ringspoke' });
    this.ringCap = svgEl('g', { class: 'ringcap' });
    this.ringTool = svgEl('g', { class: 'ringtool' });
    this.ringModel = svgEl('g', { class: 'ringmodel' });
    this.core = svgEl('text', {
      x: CX, y: CY + 3, 'text-anchor': 'middle', 'font-size': '9', fill: 'var(--muted)',
    });
    this.core.textContent = '';

    this.svg.append(this.ringSpoke, this.ringCap, this.ringTool, this.ringModel, this.core);

    this.label = document.createElement('div');
    this.label.className = 'chip-label';
    this.label.textContent = 'CAPABILITIES';
    this.note = document.createElement('div');
    this.note.className = 'chip-note';

    this.wrap.append(this.svg, this.label, this.note);
    host.appendChild(this.wrap);

    this.spokes = [];
    this.spokeIndex = new Map();
    this.count = null;
    this.classMix = null;
    this.modelCtx = null;
    this.liveTools = new Map();

    this.buildSpokes();
  }

  // The spokes are FIXED, so a tool always lights the SAME spoke. That is
  // what makes the instrument readable over time.
  buildSpokes() {
    for (let i = 0; i < SPOKE_COUNT; i += 1) {
      const a = (i / SPOKE_COUNT) * Math.PI * 2 - Math.PI / 2;
      const x1 = CX + R_SPOKE_IN * Math.cos(a);
      const y1 = CY + R_SPOKE_IN * Math.sin(a);
      const x2 = CX + R_SPOKE_OUT * Math.cos(a);
      const y2 = CY + R_SPOKE_OUT * Math.sin(a);
      const line = svgEl('line', {
        x1: x1.toFixed(2), y1: y1.toFixed(2), x2: x2.toFixed(2), y2: y2.toFixed(2),
        stroke: 'var(--steel)', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-opacity': '0.55',
      });
      this.ringSpoke.appendChild(line);
      this.spokes.push(line);
    }
  }

  clear() {
    while (this.ringCap.firstChild) this.ringCap.removeChild(this.ringCap.firstChild);
    while (this.ringTool.firstChild) this.ringTool.removeChild(this.ringTool.firstChild);
    while (this.ringModel.firstChild) this.ringModel.removeChild(this.ringModel.firstChild);
  }

  noteState(word) {
    this.note.textContent = word;
    this.note.setAttribute('data-state', word === 'UNREACHABLE' ? 'down' : 'denied');
  }

  // RING 1: banded by authority class, each band's LENGTH is its share of the
  // registry. The drawing states what the data actually contains.
  setCapabilities(caps) {
    this.clear();
    if (!caps || !caps.length) return;
    const total = caps.length;
    const counts = [0, 0, 0, 0, 0];
    for (const c of caps) {
      const cls = typeof c.class === 'number' ? c.class : 0;
      if (cls >= 0 && cls < 5) counts[cls] += 1;
    }
    const present = [];
    for (let i = 0; i < 5; i += 1) if (counts[i] > 0) present.push(i);
    const gap = 0.010;
    const scale = 1 - gap * present.length;
    let cursor = 0;
    for (const cls of present) {
      const share = (counts[cls] / total) * scale;
      const span = Math.max(0.004, share);
      this.ringCap.appendChild(svgEl('path', {
        d: arcPath(R_CAP, cursor, 1, span),
        fill: 'none', stroke: CLASS_HUE[cls] || CLASS_HUE[0],
        'stroke-width': '11', 'stroke-opacity': '0.85',
      }));
      cursor += share + gap;
    }
    this.count = total;
    this.classMix = present.map((cls) => cls + ':' + counts[cls]).join(' ');
    this.renderLabel();
  }

  // RING 2: the tool bus. A route that did not answer is a dashed neutral
  // band with its failure word - never "all tools idle".
  setToolBus(state) {
    while (this.ringTool.firstChild) this.ringTool.removeChild(this.ringTool.firstChild);
    if (!state || state.status !== 'ok') {
      const status = state && state.status ? state.status : 'unreachable';
      this.ringTool.appendChild(svgEl('circle', {
        cx: CX, cy: CY, r: R_TOOL, fill: 'none', stroke: 'var(--unknown)',
        'stroke-width': '4', 'stroke-dasharray': '3 6', 'stroke-opacity': '0.8',
      }));
      this.note.textContent = 'TOOLS ' + status;
      this.note.setAttribute('data-state', status === 'timeout' ? 'denied' : 'down');
      return;
    }
    const tools = Array.isArray(state.tools) ? state.tools : [];
    const total = tools.length || 1;
    const sweep = Math.max(0.0006, 0.8 / total);
    for (let i = 0; i < tools.length; i += 1) {
      const t = tools[i];
      const live = t && (t.mounted === true || t.state === 'mounted');
      this.ringTool.appendChild(svgEl('path', {
        d: arcPath(R_TOOL, i, total, sweep),
        fill: 'none', stroke: live ? 'var(--ok)' : 'var(--steel)',
        'stroke-width': '6', 'stroke-opacity': live ? '0.95' : '0.5',
      }));
    }
    this.note.textContent = 'TOOLS ' + tools.length;
    this.note.removeAttribute('data-state');
  }

  // RING 3: the model the daemon reports as loaded, as a disc. A hollow disc
  // is the honest drawing of "no model reported".
  setModel(active, live, ctx) {
    while (this.ringModel.firstChild) this.ringModel.removeChild(this.ringModel.firstChild);
    const loaded = typeof live === 'string' && live.length > 0;
    this.ringModel.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: R_MODEL,
      fill: loaded ? 'rgba(127, 212, 230, 0.12)' : 'none',
      stroke: loaded ? 'var(--arctic)' : 'var(--unknown)',
      'stroke-width': loaded ? '1.4' : '1',
      'stroke-dasharray': loaded ? '0' : '2 3',
    }));
    const segs = loaded ? String(live).split('/') : [];
    const base = loaded ? (segs[segs.length - 1] || 'MODEL') : 'NO MODEL';
    this.core.textContent = base.slice(0, 13);
    this.core.setAttribute('fill', loaded ? 'var(--ice)' : 'var(--unknown)');
    this.svgValue = active ? String(active) : '--';
    this.modelCtx = (typeof ctx === 'number' || typeof ctx === 'string') ? String(ctx) : null;
    this.renderLabel();
  }

  // THE SPOKES: a tool that actually RAN lights its own spoke. The spoke
  // assignment is deterministic, so the same tool always lights the same one.
  lightTool(toolName) {
    if (!toolName) return;
    let idx = this.spokeIndex.get(toolName);
    if (idx === undefined) {
      idx = this.spokeIndex.size % SPOKE_COUNT;
      this.spokeIndex.set(toolName, idx);
    }
    this.liveTools.set(toolName, idx);
    this.spokes.forEach((line, i) => {
      const live = [...this.liveTools.values()].includes(i);
      line.setAttribute('stroke', live ? 'var(--ok)' : 'var(--steel)');
      line.setAttribute('stroke-opacity', live ? '0.95' : '0.55');
      line.setAttribute('stroke-width', live ? '3.2' : '2.4');
    });
    this.note.textContent = 'ACTIVE ' + toolName;
    this.note.removeAttribute('data-state');
  }

  // When a turn closes the activity is over, but the instrument keeps its
  // memory of what ran. The spokes go back to dim steel.
  restSpokes() {
    this.liveTools.clear();
    this.spokes.forEach((line) => {
      line.setAttribute('stroke', 'var(--steel)');
      line.setAttribute('stroke-opacity', '0.55');
      line.setAttribute('stroke-width', '2.4');
    });
  }

  renderLabel() {
    const parts = [];
    parts.push('CAPABILITIES ' + (typeof this.count === 'number' ? this.count : '--'));
    if (this.classMix) parts.push(this.classMix);
    if (this.modelCtx != null) parts.push('CTX ' + this.modelCtx);
    this.label.textContent = parts.join(' - ');
  }

  // Any refusal is written on the instrument. Nothing is zeroed or blanked.
  refused(word) {
    this.clear();
    this.label.textContent = 'CAPABILITIES ' + word;
    this.note.textContent = 'not verified';
    this.note.setAttribute('data-state', 'denied');
    this.core.textContent = '?';
  }
}
