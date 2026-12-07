import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export async function shareResult(title: string, text: string): Promise<'shared' | 'copied'> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title, text, dialogTitle: title });
      return 'shared';
    } catch {
      // Fall back to clipboard if user cancels or share sheet unavailable
    }
  }
  await navigator.clipboard?.writeText(text);
  return 'copied';
}
