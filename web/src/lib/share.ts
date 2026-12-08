export async function shareResult(title: string, text: string): Promise<'shared' | 'copied'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // Fall back to clipboard if user cancels or share sheet unavailable
    }
  }
  await navigator.clipboard?.writeText(text);
  return 'copied';
}
