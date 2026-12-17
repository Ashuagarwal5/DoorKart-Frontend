/**
 * Copies text to the clipboard. The modern clipboard needs a secure page (https or localhost), and the
 * panel is often opened over plain http on the shop network, so this falls back to the older way,
 * also when a browser refuses the modern clipboard.
 * Throws if neither works.
 */
export async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Some browsers refuse the modern clipboard even on a secure page (a permission or focus
      // rule); the older way below still works there.
    }
  }
  const box = document.createElement('textarea');
  box.value = text;
  box.setAttribute('readonly', '');
  box.style.position = 'fixed';
  box.style.top = '0';
  box.style.opacity = '0';
  const previous = document.activeElement;
  document.body.appendChild(box);
  box.select();
  box.setSelectionRange(0, text.length);
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    document.body.removeChild(box);
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
  if (!copied) throw new Error('Copy is not available.');
}
