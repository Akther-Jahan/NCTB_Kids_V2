import { isSupabaseConfigured } from "../../../config/supabase";
import { useStudentStore } from "../../student/store/studentStore";
import { progressQueue } from "../storage/progressQueue";
import { progressService } from "./progressService";

let running = false;
export async function flushPendingProgress(studentId: string): Promise<void> {
  if (running || !isSupabaseConfigured || studentId.startsWith("local-")) return;
  const assertActive = () => {
    if (useStudentStore.getState().student?.id !== studentId) throw new Error("Active student changed");
  };
  running = true;
  try {
    assertActive();
    const jobs = await progressQueue.list(studentId);
    // Process in order; stop on failure so later snapshots cannot overtake earlier ones.
    for (const job of jobs) {
      assertActive();
      await progressService.syncSnapshot(job, assertActive);
      await progressQueue.remove(studentId, job.id);
    }
  } catch (error) {
    if (__DEV__) console.log("Progress sync deferred", error instanceof Error ? error.message : "Unknown error");
  } finally {
    running = false;
  }
}
