import { Clipboard, Platform } from 'react-native';

/**
 * Copies text with the Clipboard module that ships in react-native 0.88.
 * It is deprecated upstream (in favour of @react-native-clipboard/clipboard),
 * so it is isolated here: swapping the implementation later touches one file.
 * The native module is real, not a simulation - it writes the device clipboard.
 */
export function copyText(value: string): void {
  if (Platform.OS === 'web') {
    copyTextOnWeb(value);
    return;
  }
  Clipboard.setString(value);
}

/**
 * navigator.clipboard only exists in secure contexts (HTTPS or localhost);
 * the LAN http:// install is neither, so fall back to the legacy selection
 * API that still works there.
 */
function copyTextOnWeb(value: string): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText !== undefined) {
    void navigator.clipboard.writeText(value).catch(() => undefined);
    return;
  }
  if (typeof document === 'undefined') {
    return;
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(field);
  }
}
