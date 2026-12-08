export interface XiCardEntry {
  slotLabel: string;
  name: string;
  team: string;
  role: string;
  isCaptain?: boolean;
  statText?: string;
}

export async function shareOrDownloadXiCard({
  title,
  subtitle,
  entries,
  footer,
  filename = 'stumped-playing-xi.png',
}: {
  title: string;
  subtitle: string;
  entries: XiCardEntry[];
  footer: string;
  filename?: string;
}): Promise<'shared' | 'downloaded'> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const grad = ctx.createLinearGradient(0, 0, 900, 1120);
  grad.addColorStop(0, '#0b1020');
  grad.addColorStop(0.5, '#131d3b');
  grad.addColorStop(1, '#091a1c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1120);

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 852, 1072);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('STUMPED · PLAYING XI', 56, 76);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(title, 56, 128);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 56, 164);

  let y = 210;
  entries.slice(0, 11).forEach((entry, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(52, y, 796, 66);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(String(idx + 1).padStart(2, '0'), 72, y + 41);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    const label = `${entry.name}${entry.isCaptain ? ' (C)' : ''}`;
    ctx.fillText(label.slice(0, 28), 124, y + 41);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`${entry.team} · ${entry.role}`, 560, y + 40);

    if (entry.statText) {
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(entry.statText, 826, y + 41);
      ctx.textAlign = 'left';
    }
    y += 74;
  });

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(footer, 56, 1068);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not render poster');

  const file = new File([blob], filename, { type: 'image/png' });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My STUMPED Playing XI' });
    return 'shared';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
