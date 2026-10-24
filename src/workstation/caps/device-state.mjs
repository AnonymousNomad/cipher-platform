import os from 'node:os';
import fs from 'node:fs';

// Read-only view of the laptop. Uses Node built-ins only: no PowerShell, no
// subprocesses, no timeouts to race. Works even when the shell is degraded.

let diskCache = { at: 0, value: null };

function gb(bytes) {
  return Math.round((Number(bytes) / 1024 ** 3) * 10) / 10;
}

// fs.statfsSync is a built-in (Node >=18.15) and returns instantly per volume.
// Probe A:\ .. Z:\ and keep the volumes that actually exist and report space.
function nodeDisks() {
  const out = [];
  for (let i = 65; i <= 90; i++) {
    const root = String.fromCharCode(i) + ':\\';
    try {
      const s = fs.statfsSync(root);
      const total = s.blocks * s.bsize;
      if (!total) continue;
      const free = s.bavail * s.bsize;
      out.push({
        mount: root.slice(0, 2),
        total_gb: gb(total),
        free_gb: gb(free),
        used_pct: Math.round(((total - free) / total) * 100),
      });
    } catch {
      /* volume not present / not ready */
    }
  }
  return out.length ? out : null;
}

export async function deviceState({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && diskCache.value && now - diskCache.at < 30000) {
    return { ...baseState(), disks: diskCache.value, disks_cached: true };
  }
  const disks = nodeDisks();
  if (disks) diskCache = { at: now, value: disks };
  return { ...baseState(), disks: disks || diskCache.value || null };
}

function baseState() {
  const total = os.totalmem();
  const free = os.freemem();
  const cpus = os.cpus();
  return {
    host: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    uptime_s: Math.round(os.uptime()),
    cpu: { model: cpus[0]?.model || 'unknown', cores: cpus.length },
    mem: {
      total_gb: gb(total),
      free_gb: gb(free),
      used_pct: total > 0 ? Math.round(((total - free) / total) * 100) : null,
    },
    loadavg: os.loadavg ? os.loadavg().map((n) => Math.round(n * 100) / 100) : null,
  };
}
