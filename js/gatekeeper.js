// Public facilitation code, not authentication. Do not reuse a real PIN.
const NEXT_CODE = 'NIZ-5S2';
const LONG_PRESS = 1500;
export const KEY_PREFIX = 'nitzanim_v1_station05_';
export function readyForPass(elapsedMs, checks, minimumMs) {
  return elapsedMs >= minimumMs && checks.length === 3 && checks.every(Boolean);
}
export function bindGatekeeper({ logo, dialog, form, input, error, close, onStaffPass }) {
  let press = null;
  let attempt = 0;
  const cancel = () => { if (press !== null) clearTimeout(press); press = null; };
  const begin = () => {
    if (press !== null || dialog.open) return;
    press = setTimeout(() => { cancel(); attempt++; input.value = ''; error.textContent = ''; dialog.showModal(); input.focus(); }, LONG_PRESS);
  };
  logo.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) begin(); });
  ['pointerup','pointercancel','pointerleave','blur'].forEach(type => logo.addEventListener(type, cancel));
  logo.addEventListener('contextmenu', e => e.preventDefault());
  logo.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) begin(); } });
  logo.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cancel(); } });
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', cancel);
  close.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const current = ++attempt;
    const submitted = input.value;
    const valid = await window.RaceAssist?.verifyLocalPin(submitted).catch(() => false);
    if (!dialog.open || current !== attempt || input.value !== submitted) return;
    if (!valid) { error.textContent = 'הקוד לא מתאים. בדקי את כרטיס המדריכה.'; input.select(); return; }
    input.value = ''; dialog.close(); onStaffPass();
  });
}
export function showPass({ result, code, message, method, focus = false }) {
  result.hidden = !method;
  code.textContent = method ? NEXT_CODE : '';
  if (method) message.textContent = method === 'staff' ? 'המדריכה פתחה את המעבר.' : 'סיימתן את הפעילות.';
  if (method && focus) code.focus();
}
