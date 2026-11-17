import { jget, jpost } from './http-client.js';

export function buildThinkingModeControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'thinking-mode';
  button.className = 'thinktoggle';
  button.disabled = true;
  button.textContent = 'Instant';
  let state = { enabled: false, available: false };
  const render = () => {
    button.textContent = state.enabled ? 'Thinking' : 'Instant';
    button.setAttribute('aria-pressed', String(state.enabled));
    button.disabled = !state.available && !state.enabled;
    button.title = state.available
      ? 'Choose Instant or Thinking for subsequent model requests. Reasoning uses the same bounded output budget.'
      : 'Thinking requires a qualified engine update. Instant mode remains available.';
  };
  jget('/api/thinking').then(value => { state = value; render(); }).catch(() => {
    button.title = 'Thinking settings unavailable; retry after reconnecting.';
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      state = await jpost('/api/thinking', { enabled: !state.enabled });
      render();
    } catch (error) {
      render();
      button.title = 'Mode was not changed: ' + (error?.message || 'Request failed');
    }
  });
  return button;
}
