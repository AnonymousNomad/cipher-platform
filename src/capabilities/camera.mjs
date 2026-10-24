import { senses, updateSenses } from './state.mjs';

// CAMERA boundary. Prepared for a future webcam/camera organ. Camera NEVER
// activates silently: it requires explicit enable and raises a visible
// privacy indicator. No capture runtime is wired yet, so capture fails closed.

export function status() {
  const c = senses().camera;
  return {
    enabled: c.enabled,
    privacy_indicator: c.privacy_indicator,
    available: false,
    reason: 'CAMERA_BOUNDARY_ONLY',
    note: 'Camera capture is not wired yet; boundary and consent are in place.',
  };
}

export function enable() {
  updateSenses({ camera: { enabled: true, privacy_indicator: true } });
  return status();
}

export function disable() {
  updateSenses({ camera: { enabled: false, privacy_indicator: false } });
  return status();
}

export async function camera_snapshot() {
  if (!senses().camera.enabled) return { ok: false, error: 'CAMERA_NOT_ENABLED' };
  return { ok: false, error: 'CAMERA_UNAVAILABLE', note: 'No capture runtime wired.' };
}

export async function camera_session() {
  if (!senses().camera.enabled) return { ok: false, error: 'CAMERA_NOT_ENABLED' };
  return { ok: false, error: 'CAMERA_UNAVAILABLE' };
}
