export type QuestionStatus =
  | "unanswered"
  | "correct"
  | "needs_retry";

export type QuestionResult = {
  status: QuestionStatus;
  attempts: number;
  attemptsInRound: number;
  selectedOption?: number;
  selectedOptionHistory: number[];
  // Null entries represent pre-upgrade attempts. IDs remain stable across retries.
  selectedOptionAttemptIds?: (string | null)[];
  rewardGranted: boolean;
  updatedAt: string;
};

export type QuizSummary = {
  total: number;
  correct: number;
  needsRetry: number;
  unanswered: number;
  totalAttempts: number;
  roundAttempts?: number;
};

export function createQuestionResult(): QuestionResult {
  return {
    status: "unanswered",
    attempts: 0,
    attemptsInRound: 0,
    selectedOptionHistory: [],
    selectedOptionAttemptIds: [],
    rewardGranted: false,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeQuestionResult(
  value?: Partial<QuestionResult>,
): QuestionResult {
  const fallback = createQuestionResult();

  if (!value) {
    return fallback;
  }

  const history = Array.isArray(value.selectedOptionHistory)
    ? value.selectedOptionHistory : [];
  const ids = Array.isArray(value.selectedOptionAttemptIds)
    ? value.selectedOptionAttemptIds : [];
  const valid = history.map((option, index) => ({ option, id: ids[index] }))
    .filter(({ option }) => Number.isInteger(option) && option >= 0);
  return {
    ...fallback,
    ...value,
    selectedOptionHistory: valid.map(({ option }) => option),
    selectedOptionAttemptIds: valid.map(({ id }) =>
      typeof id === "string" && /^[a-z0-9-]{12,120}$/.test(id) ? id : null),
  };
}

export function summarizeQuestionResults(
  questionIds: string[],
  results: Record<string, QuestionResult>,
): QuizSummary {
  const total = questionIds.length;
  let correct = 0;
  let needsRetry = 0;
  let unanswered = 0;
  let totalAttempts = 0;
  let roundAttempts = 0;

  for (const questionId of questionIds) {
    const result = results[questionId];

    if (!result) {
      unanswered += 1;
      continue;
    }

    totalAttempts += result.attempts;
    roundAttempts += result.attemptsInRound;

    if (result.status === "correct") {
      correct += 1;
    } else if (result.status === "needs_retry") {
      needsRetry += 1;
    } else {
      unanswered += 1;
    }
  }

  return {
    total,
    correct,
    needsRetry,
    unanswered,
    totalAttempts,
    roundAttempts,
  };
}
