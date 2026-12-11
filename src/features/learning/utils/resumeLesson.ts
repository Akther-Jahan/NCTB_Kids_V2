import type { LessonSession } from "../store/lessonSessionStore";

/** Only show unfinished lessons explicitly opened by the active student. */
export function findResumeLesson(sessions: Record<string, LessonSession>, studentId?: string) {
  if (!studentId) return undefined;
  return Object.values(sessions)
    .filter((s) => !s.lessonCompletedAt && s.resume?.studentId === studentId &&
      typeof s.resume.title === "string" && s.resume.title.trim().length > 0 &&
      Number.isInteger(s.resume.totalSteps) && s.resume.totalSteps > 0 &&
      Number.isInteger(s.step) && s.step >= 0 &&
      Number.isFinite(Date.parse(s.updatedAt)))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
}
