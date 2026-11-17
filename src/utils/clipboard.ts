/**
 * Fail-safe clipboard copy utility.
 * Works seamlessly inside iframes, restricted permissions environments,
 * mobile browsers and desktop browsers without throwing unhandled exceptions.
 */

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  // Always cache in internal app storage for immediate in-app paste
  try {
    sessionStorage.setItem('vora_last_copied_text', text);
    localStorage.setItem('vora_last_copied_text', text);
  } catch {}

  // 1. Try modern asynchronous Clipboard API if permitted
  if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (apiErr) {
      console.warn('navigator.clipboard.writeText blocked or failed, attempting execCommand fallback:', apiErr);
    }
  }

  // 2. Fallback: temporary hidden textarea with document.execCommand('copy')
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    textArea.style.opacity = '0';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);

    // iOS and Safari compatibility
    textArea.focus({ preventScroll: true });
    textArea.setSelectionRange(0, text.length);
    textArea.select();

    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    if (successful) return true;
  } catch (execErr) {
    console.warn('execCommand copy fallback failed:', execErr);
  }

  return false;
}
