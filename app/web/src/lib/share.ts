export async function copyShareText(text: string, toast: (msg: string, kind?: 'info' | 'gold' | 'success' | 'error') => void) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    toast('Result copied to clipboard!', 'success');
  } catch {
    toast('Could not copy to clipboard', 'error');
  }
}

export function formatWordleShare(state: any) {
  const score = state.status === 'won' ? `${state.guesses.length}/${state.maxGuesses}` : `X/${state.maxGuesses}`;
  const rows = (state.guesses || [])
    .map((g: any) =>
      ['nation', 'role', 'team', 'debut', 'titles', 'caps']
        .map((k) => (g.clue[k]?.state === 'exact' ? '🟩' : g.clue[k]?.state === 'close' ? '🟨' : '⬛'))
        .join(''),
    )
    .join('\n');
  return `STUMPED Wordle (${state.day || 'Daily'}) · ${score}\n${rows}`;
}

export function formatGridShare(state: any) {
  const cells = state.cells || [];
  const rows: string[] = [];
  for (let r = 0; r < 3; r += 1) {
    rows.push(
      [0, 1, 2]
        .map((c) => {
          const cell = cells[r * 3 + c];
          return cell && !cell.revealed ? '🟩' : '⬛';
        })
        .join(''),
    );
  }
  const rarity = state.immaculateScore !== null ? ` · Avg Rarity ${state.immaculateScore}%` : '';
  return `STUMPED 3×3 Grid (${state.day || 'Daily'}) · ${state.filled}/9${rarity}\n${rows.join('\n')}`;
}

export function formatPathShare(state: any) {
  const result = state.status === 'won' ? `Solved (${state.misses.length}/${state.maxMisses} misses)` : `Missed (${state.maxMisses}/${state.maxMisses})`;
  const dots = (state.stints || []).map(() => '🟩').join('') + '⬛'.repeat(state.hidden || 0);
  return `STUMPED Franchise Path (${state.day || 'Daily'}) · ${result}\n${dots}`;
}

export function formatTriviaShare(state: any) {
  const correct = (state.answers || []).filter((a: any) => a.correct).length;
  const boxes = (state.answers || []).map((a: any) => (a.correct ? '🟩' : '⬛')).join('');
  return `STUMPED Dugout Trivia (${state.day || 'Daily'}) · ${correct}/${state.total} (${state.score} pts)\n${boxes}`;
}
