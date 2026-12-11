import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QuestionResult } from "../types/questionResults";

export type PendingProgress = {
  id: string;
  studentId: string;
  chapterId: string;
  questionIds: string[];
  results: Record<string, QuestionResult>;
  complete: boolean;
};

const KEY = "nctb_pending_progress_v1:";
let storageTail: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const next = storageTail.then(work, work);
  storageTail = next.catch(() => undefined);
  return next;
}
async function read(studentId: string): Promise<PendingProgress[]> {
  const raw = await AsyncStorage.getItem(KEY + studentId);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.some((job) => !job || job.studentId !== studentId || typeof job.id !== "string" || typeof job.chapterId !== "string" || !Array.isArray(job.questionIds) || !job.results)) {
    throw new Error("Invalid saved progress queue");
  }
  return value as PendingProgress[];
}
export const progressQueue = {
  list(studentId: string) {
    return serialized(() => read(studentId));
  },
  enqueue(input: Omit<PendingProgress, "id">) {
    // Serialize before awaiting storage so later session edits cannot mutate the snapshot.
    const snapshot = JSON.parse(JSON.stringify(input)) as Omit<PendingProgress, "id">;
    return serialized(async () => {
      const jobs = await read(snapshot.studentId);
      const job: PendingProgress = { ...snapshot, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
      await AsyncStorage.setItem(KEY + snapshot.studentId, JSON.stringify([...jobs, job]));
      return job;
    });
  },
  remove(studentId: string, id: string) {
    return serialized(async () => {
      const jobs = await read(studentId);
      await AsyncStorage.setItem(KEY + studentId, JSON.stringify(jobs.filter(job => job.id !== id)));
    });
  },
};
