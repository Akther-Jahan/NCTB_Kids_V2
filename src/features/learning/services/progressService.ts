import { supabase } from "../../../config/supabase";
import { useLessonSessionStore } from "../store/lessonSessionStore";
import { normalizeQuestionResult, type QuestionResult } from "../types/questionResults";

type QuizQuestionRow = {
  id: string;
};

type QuizOptionRow = {
  id: string;
  question_id: string;
  option_order: number;
};

type ExistingAttemptRow = {
  question_id: string;
  client_attempt_id: string | null;
  selected_option_id: string;
};

function throwSupabaseError(
  error: { message: string } | null,
) {
  if (error) {
    throw new Error(error.message);
  }
}

export async function submitQuizAnswer(
  studentId: string,
  questionId: string,
  selectedOptionId: string,
  attemptId: string | null,
  legacyOrdinal: number | null,
) {
  const { data, error } = await supabase.rpc(
    "submit_quiz_answer_once",
    {
      p_student_id: studentId,
      p_question_id: questionId,
      p_selected_option_id: selectedOptionId,
      p_attempt_id: attemptId,
      p_legacy_ordinal: legacyOrdinal,
    },
  );

  throwSupabaseError(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.is_correct !== "boolean") throw new Error("Quiz verification returned no result");
  return row.is_correct as boolean;
}

async function syncQuizAttempts(
  studentId: string,
  chapterId: string,
  allowedQuestionIds?: string[],
  snapshot?: Record<string, QuestionResult>,
  assertActive: () => void = () => {},
) {
  assertActive();
  if (
    allowedQuestionIds !== undefined &&
    allowedQuestionIds.length === 0
  ) {
    return;
  }

  let questionQuery = supabase
    .from("quiz_questions")
    .select("id")
    .eq("chapter_id", chapterId)
    .eq("status", "published");

  if (allowedQuestionIds) {
    questionQuery = questionQuery.in(
      "id",
      allowedQuestionIds,
    );
  }

  const {
    data: questionData,
    error: questionError,
  } = await questionQuery.order(
    "order_index",
    { ascending: true },
  );

  throwSupabaseError(questionError);

  assertActive();
  const questions =
    (questionData ?? []) as unknown as QuizQuestionRow[];

  if (snapshot && allowedQuestionIds?.some(id => snapshot[id]?.selectedOptionHistory.length && !questions.some(q => q.id === id))) {
    throw new Error("Saved quiz is no longer published");
  }

  if (questions.length === 0) {
    return;
  }

  const questionIds = questions.map(
    (question) => question.id,
  );

  const [optionResult, attemptResult] =
    await Promise.all([
      supabase
        .from("quiz_options")
        .select(
          "id, question_id, option_order",
        )
        .in("question_id", questionIds)
        .order("option_order", {
          ascending: true,
        }),

      supabase
        .from("activity_attempts")
        .select("question_id, client_attempt_id, selected_option_id")
        .eq("student_id", studentId)
        .in("question_id", questionIds),
    ]);

  throwSupabaseError(optionResult.error);
  throwSupabaseError(attemptResult.error);

  const options =
    (optionResult.data ?? []) as unknown as QuizOptionRow[];

  const existingAttempts =
    (attemptResult.data ?? []) as unknown as ExistingAttemptRow[];

  const questionResults = snapshot ??
    useLessonSessionStore.getState().sessions[
      chapterId
    ]?.questionResults ?? {};

  for (const question of questions) {
    const questionOptions = options
      .filter(
        (option) =>
          option.question_id === question.id,
      )
      .sort(
        (a, b) =>
          a.option_order - b.option_order,
      );

    if (questionOptions.length < 2) {
      if (snapshot?.[question.id]?.selectedOptionHistory.length) throw new Error("Saved quiz options are unavailable");
      if (__DEV__) console.log(
        "Skipping cloud quiz sync because the published question has fewer than two options:",
        question.id,
      );
      continue;
    }

    const localResult = normalizeQuestionResult(
      questionResults[question.id],
    );
    const localHistory =
      localResult.selectedOptionHistory;

    if (localHistory.length === 0) {
      continue;
    }

    const existingForQuestion = existingAttempts.filter(
      (attempt) => attempt.question_id === question.id,
    );
    const savedLegacyCount = existingForQuestion.filter(
      (attempt) => !attempt.client_attempt_id,
    ).length;
    let legacyOrdinal = 0;
    for (const [index, selectedOptionIndex] of localHistory.entries()) {
      const attemptId = localResult.selectedOptionAttemptIds?.[index] ?? null;
      if (!attemptId) {
        legacyOrdinal += 1;
        // Preserve the pre-upgrade cumulative-count behavior for old history only.
        if (legacyOrdinal <= savedLegacyCount) continue;
      }
      const selectedOption =
        questionOptions[selectedOptionIndex];

      if (!selectedOption) {
        if (snapshot) throw new Error("Saved quiz option no longer exists");
        if (__DEV__) console.log(
          "Skipping one cloud quiz attempt because the saved option index no longer matches published options:",
          question.id,
          selectedOptionIndex,
        );
        continue;
      }

      assertActive();
      if (attemptId) {
        const existing = existingForQuestion.find(row => row.client_attempt_id === attemptId);
        if (existing) {
          if (existing.selected_option_id !== selectedOption.id) {
            throw new Error("Saved quiz option changed after submission");
          }
          continue;
        }
      }
      await submitQuizAnswer(studentId, question.id, selectedOption.id,
        attemptId, attemptId ? null : legacyOrdinal);
    }
  }
}

export const progressService = {
  async syncSnapshot(job: import("../storage/progressQueue").PendingProgress, assertActive: () => void) {
    await syncQuizAttempts(job.studentId, job.chapterId, job.questionIds, job.results, assertActive);
    if (job.complete) {
      assertActive();
      const { error } = await supabase.rpc("complete_chapter", {
        p_student_id: job.studentId,
        p_chapter_id: job.chapterId,
      });
      throwSupabaseError(error);
    }
  },
  async syncQuizAttempts(
    studentId: string,
    chapterId: string,
    allowedQuestionIds?: string[],
  ) {
    await syncQuizAttempts(
      studentId,
      chapterId,
      allowedQuestionIds,
    );
  },

  async completeChapter(
    studentId: string,
    chapterId: string,
    allowedQuestionIds?: string[],
  ) {
    await syncQuizAttempts(
      studentId,
      chapterId,
      allowedQuestionIds,
    );

    const { data, error } = await supabase.rpc(
      "complete_chapter",
      {
        p_student_id: studentId,
        p_chapter_id: chapterId,
      },
    );

    throwSupabaseError(error);

    return data;
  },
};
