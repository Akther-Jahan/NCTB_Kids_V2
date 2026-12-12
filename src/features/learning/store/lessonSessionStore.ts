import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import {
  normalizeQuestionResult,
  type QuestionResult,
} from "../types/questionResults";

const STORAGE_KEY = "nctb_kids_lesson_sessions_v3";
let activeKey: string | null = null;
let loadVersion = 0;

export const DEFAULT_QUIZ_MAX_ATTEMPTS = 3;

export type LessonSession = {
  chapterId: string;
  step: number;
  startedAt: string;
  updatedAt: string;
  completedActivityIds: string[];
  attemptsByActivity: Record<string, number>;
  questionResults: Record<string, QuestionResult>;
  lessonCompletedAt?: string;
  resume?: { studentId: string; title: string; totalSteps: number };
};

export type SubmitQuestionAnswerInput = {
  chapterId: string;
  activityId: string;
  selectedOption: number;
  attemptId?: string;
  correct: boolean;
  maxAttempts?: number;
};

export type SubmitQuestionAnswerResult = {
  question: QuestionResult;
  canGoNext: boolean;
  becameCorrect: boolean;
  rewardAllowed: boolean;
};

type LessonSessionStore = {
  sessions: Record<string, LessonSession>;
  loadSessions: (studentId?: string) => Promise<void>;
  startOrResume: (
    chapterId: string,
  ) => LessonSession;
  startFreshRun: (
    chapterId: string,
  ) => LessonSession;
  rememberLesson: (chapterId: string, studentId: string, title: string, totalSteps: number) => void;
  setStep: (
    chapterId: string,
    step: number,
  ) => void;
  markActivityComplete: (
    chapterId: string,
    activityId: string,
  ) => void;
  recordAttempt: (
    chapterId: string,
    activityId: string,
  ) => void;
  selectQuestionOption: (
    chapterId: string,
    activityId: string,
    selectedOption: number,
  ) => void;
  submitQuestionAnswer: (
    input: SubmitQuestionAnswerInput,
  ) => SubmitQuestionAnswerResult;
  markQuestionRewardGranted: (
    chapterId: string,
    activityId: string,
  ) => void;
  resetQuestionForRetry: (
    chapterId: string,
    activityId: string,
    force?: boolean,
  ) => void;
  resetRetryQuestions: (
    chapterId: string,
  ) => string[];
  clearSession: (chapterId: string) => void;
  resetAllSessions: () => Promise<void>;
};

// Non-secret idempotency key; generated once when an answer is recorded.
export function createAttemptId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeMaxAttempts(value?: number) {
  if (!Number.isFinite(value)) {
    return DEFAULT_QUIZ_MAX_ATTEMPTS;
  }

  return Math.max(
    1,
    Math.min(5, Math.round(value as number)),
  );
}

function createSession(
  chapterId: string,
): LessonSession {
  const now = nowIso();

  return {
    chapterId,
    step: 0,
    startedAt: now,
    updatedAt: now,
    completedActivityIds: [],
    attemptsByActivity: {},
    questionResults: {},
  };
}

function normalizeQuestionResults(
  value: unknown,
): Record<string, QuestionResult> {
  if (!value || typeof value !== "object") {
    return {};
  }

  return Object.fromEntries(
    Object.entries(
      value as Record<
        string,
        Partial<QuestionResult>
      >,
    ).map(([activityId, result]) => [
      activityId,
      normalizeQuestionResult(result),
    ]),
  );
}

function normalizeSession(
  chapterId: string,
  session: Partial<LessonSession> | undefined,
): LessonSession {
  const fallback = createSession(chapterId);

  if (!session) {
    return fallback;
  }

  return {
    ...fallback,
    ...session,
    chapterId,
    completedActivityIds: Array.isArray(
      session.completedActivityIds,
    )
      ? session.completedActivityIds
      : [],
    attemptsByActivity:
      session.attemptsByActivity &&
      typeof session.attemptsByActivity === "object"
        ? session.attemptsByActivity
        : {},
    questionResults: normalizeQuestionResults(
      session.questionResults,
    ),
  };
}

function normalizeSessions(
  input: Record<string, Partial<LessonSession>>,
) {
  return Object.fromEntries(
    Object.entries(input).map(
      ([chapterId, session]) => [
        chapterId,
        normalizeSession(chapterId, session),
      ],
    ),
  );
}

async function persist(sessions: Record<string, LessonSession>) {
  const key = activeKey;
  if (key) await AsyncStorage.setItem(key, JSON.stringify(sessions));
}

export const useLessonSessionStore =
  create<LessonSessionStore>((set, get) => ({
    sessions: {},

    loadSessions: async (studentId) => {
      const version = ++loadVersion;
      const key = studentId ? `${STORAGE_KEY}:${studentId}` : null;
      activeKey = null;
      set({ sessions: {} });
      if (!key) return;
      const raw = await AsyncStorage.getItem(key);
      if (version !== loadVersion) return;
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Record<string, Partial<LessonSession>>;
          set({ sessions: parsed && typeof parsed === "object" ? normalizeSessions(parsed) : {} });
        } catch { console.warn("Invalid student lesson sessions"); }
      }
      activeKey = key;
    },

    startOrResume: (chapterId) => {
      const existing =
        get().sessions[chapterId];

      if (existing) {
        return existing;
      }

      const session = createSession(chapterId);

      const sessions = {
        ...get().sessions,
        [chapterId]: session,
      };

      set({ sessions });
      void persist(sessions);

      return session;
    },

    startFreshRun: (chapterId) => {
      const previous = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );
      const timestamp = nowIso();

      const questionResults = Object.fromEntries(
        Object.entries(previous.questionResults).map(
          ([activityId, stored]) => {
            const question =
              normalizeQuestionResult(stored);
            const nextQuestion: QuestionResult = {
              ...question,
              status: "unanswered",
              attemptsInRound: 0,
              updatedAt: timestamp,
            };

            delete nextQuestion.selectedOption;

            return [activityId, nextQuestion];
          },
        ),
      );

      const session: LessonSession = {
        ...createSession(chapterId),
        questionResults,
        updatedAt: timestamp,
      };

      const sessions = {
        ...get().sessions,
        [chapterId]: session,
      };

      set({ sessions });
      void persist(sessions);

      return session;
    },

    rememberLesson: (chapterId, studentId, title, totalSteps) => {
      const current = get().sessions[chapterId];
      if (!current || current.lessonCompletedAt || !studentId || totalSteps < 1) return;
      const old = current.resume;
      if (old?.studentId === studentId && old.title === title && old.totalSteps === totalSteps) return;
      const sessions = {
        ...get().sessions,
        [chapterId]: { ...current, resume: { studentId, title, totalSteps } },
      };
      set({ sessions });
      void persist(sessions);
    },

    setStep: (chapterId, step) => {
      const current = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          step: Math.max(0, step),
          updatedAt: nowIso(),
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    markActivityComplete: (
      chapterId,
      activityId,
    ) => {
      const current = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );

      if (
        current.completedActivityIds.includes(
          activityId,
        )
      ) {
        return;
      }

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          completedActivityIds: [
            ...current.completedActivityIds,
            activityId,
          ],
          updatedAt: nowIso(),
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    recordAttempt: (
      chapterId,
      activityId,
    ) => {
      const current = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          attemptsByActivity: {
            ...current.attemptsByActivity,
            [activityId]:
              (current.attemptsByActivity[
                activityId
              ] ?? 0) + 1,
          },
          updatedAt: nowIso(),
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    selectQuestionOption: (
      chapterId,
      activityId,
      selectedOption,
    ) => {
      const current = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );
      const previous = normalizeQuestionResult(
        current.questionResults[activityId],
      );

      if (previous.status === "correct") {
        return;
      }

      const timestamp = nowIso();
      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          questionResults: {
            ...current.questionResults,
            [activityId]: {
              ...previous,
              selectedOption,
              updatedAt: timestamp,
            },
          },
          updatedAt: timestamp,
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    submitQuestionAnswer: ({
      chapterId,
      activityId,
      selectedOption,
      attemptId,
      correct,
      maxAttempts,
    }) => {
      const current = normalizeSession(
        chapterId,
        get().sessions[chapterId],
      );
      const previous = normalizeQuestionResult(
        current.questionResults[activityId],
      );

      if (previous.status === "correct") {
        return {
          question: previous,
          canGoNext: true,
          becameCorrect: false,
          rewardAllowed: false,
        };
      }

      const limit =
        normalizeMaxAttempts(maxAttempts);
      const attempts = previous.attempts + 1;
      const attemptsInRound =
        previous.attemptsInRound + 1;
      const timestamp = nowIso();
      const status = correct
        ? "correct"
        : attemptsInRound >= limit
          ? "needs_retry"
          : "unanswered";

      const question: QuestionResult = {
        ...previous,
        status,
        attempts,
        attemptsInRound,
        selectedOption,
        selectedOptionHistory: [
          ...previous.selectedOptionHistory,
          selectedOption,
        ],
        selectedOptionAttemptIds: [
          ...(previous.selectedOptionAttemptIds ?? previous.selectedOptionHistory.map(() => null)),
          attemptId ?? createAttemptId(),
        ],
        updatedAt: timestamp,
      };

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          attemptsByActivity: {
            ...current.attemptsByActivity,
            [activityId]: attempts,
          },
          questionResults: {
            ...current.questionResults,
            [activityId]: question,
          },
          updatedAt: timestamp,
        },
      };

      set({ sessions });
      void persist(sessions);

      const becameCorrect = correct;

      return {
        question,
        canGoNext:
          status === "correct" ||
          attemptsInRound >= limit,
        becameCorrect,
        rewardAllowed:
          becameCorrect &&
          !previous.rewardGranted,
      };
    },

    markQuestionRewardGranted: (
      chapterId,
      activityId,
    ) => {
      const current = get().sessions[chapterId];
      const previous =
        current?.questionResults[activityId];

      if (
        !current ||
        !previous ||
        previous.rewardGranted
      ) {
        return;
      }

      const timestamp = nowIso();
      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          questionResults: {
            ...current.questionResults,
            [activityId]: {
              ...previous,
              rewardGranted: true,
              updatedAt: timestamp,
            },
          },
          updatedAt: timestamp,
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    resetQuestionForRetry: (
      chapterId,
      activityId,
      force = false,
    ) => {
      const current = get().sessions[chapterId];
      const previous =
        current?.questionResults[activityId];

      if (!current) {
        return;
      }

      const normalized =
        normalizeQuestionResult(previous);

      if (
        normalized.status === "correct" &&
        !force
      ) {
        return;
      }

      const question: QuestionResult = {
        ...normalized,
        status: "unanswered",
        attemptsInRound: 0,
        updatedAt: nowIso(),
      };

      delete question.selectedOption;

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          completedActivityIds:
            current.completedActivityIds.filter(
              (id) => id !== activityId,
            ),
          questionResults: {
            ...current.questionResults,
            [activityId]: question,
          },
          updatedAt: nowIso(),
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    resetRetryQuestions: (chapterId) => {
      const current = get().sessions[chapterId];

      if (!current) {
        return [];
      }

      const retryIds = Object.entries(
        current.questionResults,
      )
        .filter(
          ([, result]) =>
            normalizeQuestionResult(result)
              .status !== "correct",
        )
        .map(([activityId]) => activityId);

      const questionResults = {
        ...current.questionResults,
      };

      for (const activityId of retryIds) {
        const previous =
          normalizeQuestionResult(
            questionResults[activityId],
          );
        const next: QuestionResult = {
          ...previous,
          status: "unanswered",
          attemptsInRound: 0,
          updatedAt: nowIso(),
        };

        delete next.selectedOption;
        questionResults[activityId] = next;
      }

      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...current,
          completedActivityIds:
            current.completedActivityIds.filter(
              (id) => !retryIds.includes(id),
            ),
          questionResults,
          updatedAt: nowIso(),
        },
      };

      set({ sessions });
      void persist(sessions);

      return retryIds;
    },

    clearSession: (chapterId) => {
      const current = get().sessions[chapterId];

      if (!current) {
        return;
      }

      const timestamp = nowIso();
      const sessions = {
        ...get().sessions,
        [chapterId]: {
          ...createSession(chapterId),
          questionResults:
            current.questionResults ?? {},
          lessonCompletedAt: timestamp,
          updatedAt: timestamp,
        },
      };

      set({ sessions });
      void persist(sessions);
    },

    resetAllSessions: async () => {
      const key = activeKey;
      set({ sessions: {} });
      if (key) await AsyncStorage.removeItem(key);
    },
  }));
