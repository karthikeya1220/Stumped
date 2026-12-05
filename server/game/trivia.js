/**
 * Daily Dugout Trivia.
 *
 * The browser receives the questions and options only. Correct answers,
 * explanations and the running score are decided here, so the answer key never
 * ships to the client.
 */
export const POINTS_BASE = 100;
export const POINTS_STREAK_BONUS = 20;

export function newTriviaRun() {
  return { answers: [], score: 0, streak: 0, bestStreak: 0, status: 'playing' };
}

export function submitTriviaAnswer(run, questions, questionIndex, choice) {
  if (run.status !== 'playing') return { error: "Today's quiz is already complete." };
  if (!Number.isInteger(questionIndex) || questionIndex !== run.answers.length) {
    return { error: 'That question is not the current one.' };
  }
  const question = questions[questionIndex];
  if (!question) return { error: 'No such question.' };
  if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
    return { error: 'Pick one of the options.' };
  }

  const correct = choice === question.answerIndex;
  run.streak = correct ? run.streak + 1 : 0;
  run.bestStreak = Math.max(run.bestStreak, run.streak);
  const points = correct ? POINTS_BASE + run.streak * POINTS_STREAK_BONUS : 0;
  run.score += points;

  run.answers.push({
    choice,
    correct,
    answerIndex: question.answerIndex,
    explanation: question.exp,
    points,
  });

  const done = run.answers.length >= questions.length;
  if (done) run.status = 'finished';

  return {
    correct,
    answerIndex: question.answerIndex,
    explanation: question.exp,
    answer: question.options[question.answerIndex],
    points,
    streak: run.streak,
    score: run.score,
    done,
    correctCount: run.answers.filter((answer) => answer.correct).length,
  };
}
