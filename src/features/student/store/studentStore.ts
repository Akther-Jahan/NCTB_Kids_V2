import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import { isSupabaseConfigured, supabase } from "../../../config/supabase";
import { useGamificationStore } from "../../gamification/store/gamificationStore";
import { useLessonSessionStore } from "../../learning/store/lessonSessionStore";
import { useQuizSessionStore } from "../../lessons/store/quizSessionStore";
import { parentService } from "../../parent/services/parentService";
import {
  studentService,
  type StudentRow,
} from "../services/studentService";

const STORAGE_KEY = "nctb_student_v2";
const CACHED_STARTUP_CHECK_MS = 4000;

// Only use this for reads. A late result must never mutate the stores.
async function startupRead<T>(read: () => Promise<T>, deadline: number): Promise<T> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("Startup cloud check timed out");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Startup cloud check timed out")), remaining);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export type StudentProfile = {
  id: string;
  studentCode: string;
  classLevel: number;
  nickname: string;
  avatar: string;
  parentLinked: boolean;
  accountType: "guest" | "parent";
  totalPoints: number;
  recoveryCode: string | null;
  recoveryAcknowledged: boolean;
};

type StudentStore = {
  student: StudentProfile | null;
  createStudent: (
    classLevel: number,
  ) => Promise<StudentProfile>;
  loadStudent: () => Promise<void>;
  restoreStudent: (
    studentCode: string,
    recoveryCode: string,
  ) => Promise<StudentProfile>;
  restoreLinkedChild: (
    studentId: string,
  ) => Promise<StudentProfile>;
  acknowledgeRecovery: () => Promise<void>;
  linkParent: () => Promise<void>;
  clearStudent: () => Promise<void>;
};

function validStudent(
  value: unknown,
): value is StudentProfile {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return false;
  }

  const item =
    value as Partial<StudentProfile>;

  return (
    typeof item.id === "string" &&
    typeof item.studentCode === "string" &&
    Number.isInteger(item.classLevel) &&
    Number(item.classLevel) >= 1 &&
    Number(item.classLevel) <= 3
  );
}

function avatarFromKey(
  avatarKey: string,
) {
  if (avatarKey === "tiger-1") {
    return "🐯";
  }

  if (avatarKey === "lion-1") {
    return "🦁";
  }

  return "🐼";
}

function mapStudentRow(
  row: StudentRow,
  parentLinked: boolean,
  recoveryAcknowledged: boolean,
): StudentProfile {
  return {
    id: row.id,
    studentCode: row.student_code,
    classLevel: row.class_level,
    nickname: row.display_name,
    avatar: avatarFromKey(
      row.avatar_key,
    ),
    parentLinked,
    accountType: parentLinked
      ? "parent"
      : "guest",
    totalPoints: row.total_points,
    recoveryCode: row.recovery_code,
    recoveryAcknowledged:
      !row.recovery_code ||
      recoveryAcknowledged,
  };
}

function createLocalStudent(
  classLevel: number,
): StudentProfile {
  const random = Math.floor(
    10000 + Math.random() * 90000,
  );

  return {
    id:
      `local-${Date.now()}-${random}`,
    studentCode:
      `NCTB-C${classLevel}-${random}`,
    classLevel,
    nickname: "তুমি",
    avatar: "🐯",
    parentLinked: false,
    accountType: "guest",
    totalPoints: 0,
    recoveryCode: null,
    recoveryAcknowledged: true,
  };
}

async function saveStudent(
  profile: StudentProfile,
) {
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(profile),
  );
}

async function readCachedStudent():
  Promise<StudentProfile | null> {
  const raw =
    await AsyncStorage.getItem(
      STORAGE_KEY,
    );

  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown =
      JSON.parse(raw);

    if (!validStudent(parsed)) {
      await AsyncStorage.removeItem(
        STORAGE_KEY,
      );
      return null;
    }

    return {
      ...parsed,
      nickname:
        parsed.nickname ?? "তুমি",
      avatar:
        parsed.avatar ?? "🐯",
      parentLinked:
        parsed.parentLinked ?? false,
      accountType:
        parsed.accountType ?? "guest",
      totalPoints:
        parsed.totalPoints ?? 0,
      recoveryCode:
        parsed.recoveryCode ?? null,
      recoveryAcknowledged:
        parsed.recoveryAcknowledged ??
        parsed.id.startsWith("local-"),
    };
  } catch {
    await AsyncStorage.removeItem(
      STORAGE_KEY,
    );
    return null;
  }
}

async function loadStudentLearningState(studentId?: string) {
  await Promise.all([
    useGamificationStore.getState().loadLocalProgress(studentId),
    useLessonSessionStore.getState().loadSessions(studentId),
    useQuizSessionStore.getState().load(studentId),
  ]);
}

async function prepareStudentLearningState(profile: StudentProfile) {
  await loadStudentLearningState(profile.id);
  // Never assign legacy shared data to a student without ownership evidence.
  const existing = await AsyncStorage.getItem(`nctb_kids_local_progress_v2:${profile.id}`);
  if (!existing && isSupabaseConfigured && !profile.id.startsWith("local-")) {
    try {
      const progress = await studentService.getRecoveryProgress(profile.id, profile.classLevel);
      useGamificationStore.getState().replaceProgress(progress);
      await useGamificationStore.getState().saveProgress();
    } catch (error) {
      console.warn("Cloud progress unavailable; local progress retained", error);
    }
  }
}

export const useStudentStore =
  create<StudentStore>(
    (set, get) => ({
      student: null,

      createStudent: async (
        classLevel,
      ) => {
        const existing =
          get().student;

        if (existing) {
          return existing;
        }

        let profile: StudentProfile;

        if (isSupabaseConfigured) {
          const user =
            await studentService
              .ensureSession();

          const existingStudent =
            await studentService
              .findChildDeviceStudent(
                user.id,
              );

          if (existingStudent) {
            const parentLinked =
              await studentService
                .hasParentLink(
                  existingStudent.id,
                );

            profile = mapStudentRow(
              existingStudent,
              parentLinked,
              false,
            );
          } else {
            const row =
              await studentService
                .createStudent(
                  classLevel,
                );

            profile = mapStudentRow(
              row,
              false,
              false,
            );
          }
        } else {
          profile =
            createLocalStudent(
              classLevel,
            );
        }

        await prepareStudentLearningState(profile);
        await saveStudent(profile);
        set({ student: profile });

        return profile;
      },

      loadStudent: async () => {
        const cached =
          await readCachedStudent();

        if (
          !isSupabaseConfigured ||
          cached?.id.startsWith(
            "local-",
          )
        ) {
          if (cached) await prepareStudentLearningState(cached);
          set({ student: cached });
          return;
        }

        // Existing profiles get a bounded, read-only cloud check. New profiles
        // and explicit recovery still use the normal authenticated flow.
        if (cached) {
          const deadline = Date.now() + CACHED_STARTUP_CHECK_MS;
          let row: StudentRow | null;
          try {
            const session = await startupRead(() => supabase.auth.getSession(), deadline);
            if (session.error) throw new Error(session.error.message);
            const user = session.data.session?.user;
            // Do not create a new anonymous identity as part of a timed read.
            row = user
              ? await startupRead(() => studentService.findChildDeviceStudent(user.id), deadline)
              : null;
          } catch {
            // Same offline fallback as before, without a second cloud request.
            await loadStudentLearningState(cached.id);
            set({ student: cached });
            if (__DEV__) console.log("Startup: cached student (cloud unavailable)");
            return;
          }

          if (row) {
            const verifiedRow = row;
            let parentLinked = cached.id === verifiedRow.id && cached.parentLinked;
            try {
              parentLinked = await startupRead(() => studentService.hasParentLink(verifiedRow.id), deadline);
            } catch {
              // Parent status is display metadata, not an authorization check.
            }
            const profile = mapStudentRow(
              verifiedRow, parentLinked,
              cached.id === verifiedRow.id ? cached.recoveryAcknowledged : false,
            );
            // When identity changes, keep the normal recovery hydration path.
            // For the same verified student, use existing local data first.
            if (profile.id !== cached.id) {
              await prepareStudentLearningState(profile);
            } else {
              await loadStudentLearningState(profile.id);
              const existing = await AsyncStorage.getItem(`nctb_kids_local_progress_v2:${profile.id}`);
              if (!existing) {
                try {
                  const progress = await startupRead(
                    () => studentService.getRecoveryProgress(profile.id, profile.classLevel),
                    deadline,
                  );
                  useGamificationStore.getState().replaceProgress(progress);
                  await useGamificationStore.getState().saveProgress();
                } catch {
                  if (__DEV__) console.log("Startup: cloud progress unavailable; local data retained");
                }
              }
            }
            await saveStudent(profile);
            set({ student: profile });
            if (__DEV__) console.log("Startup: verified student");
            return;
          }

          // A successful lookup with no session/link is not a network failure.
          // Do not reopen the cached account; keep its scoped learning files.
          await AsyncStorage.removeItem(STORAGE_KEY);
          await loadStudentLearningState();
          set({ student: null });
          return;
        }

        try {
          const user = await studentService.ensureSession();
          const row = await studentService.findChildDeviceStudent(user.id);
          if (!row) {
            await AsyncStorage.removeItem(STORAGE_KEY);
            await loadStudentLearningState();
            set({ student: null });
            return;
          }
          const parentLinked = await studentService.hasParentLink(row.id);
          const profile = mapStudentRow(row, parentLinked, false);
          await prepareStudentLearningState(profile);
          await saveStudent(profile);
          set({ student: profile });
        } catch (error) {
          set({ student: null });
          throw error;
        }
      },

      restoreStudent: async (
        studentCode,
        recoveryCode,
      ) => {
        if (!isSupabaseConfigured) {
          throw new Error(
            "Cloud sync is not configured.",
          );
        }

        const row =
          await studentService
            .restoreStudent(
              studentCode,
              recoveryCode,
            );

        const parentLinked =
          await studentService
            .hasParentLink(row.id);

        const profile =
          mapStudentRow(
            row,
            parentLinked,
            true,
          );

        await prepareStudentLearningState(profile);
        await saveStudent(profile);

        set({ student: profile });

        return profile;
      },

      restoreLinkedChild: async (
        studentId,
      ) => {
        if (!isSupabaseConfigured) {
          throw new Error(
            "Cloud sync is not configured.",
          );
        }

        const recoveryToken = await studentService.issueRecoveryToken();

        await parentService
          .recoverLinkedChild(
            studentId,
            recoveryToken,
          );

        const row =
          await studentService
            .getStudent(studentId);

        if (!row) {
          throw new Error(
            "Recovered child profile could not be loaded.",
          );
        }

        const profile =
          mapStudentRow(
            row,
            true,
            true,
          );

        await prepareStudentLearningState(profile);
        await saveStudent(profile);

        set({ student: profile });

        return profile;
      },

      acknowledgeRecovery:
        async () => {
          const student =
            get().student;

          if (!student) {
            return;
          }

          const next: StudentProfile = {
            ...student,
            recoveryAcknowledged:
              true,
          };

          await saveStudent(next);
          set({ student: next });
        },

      linkParent: async () => {
        const student =
          get().student;

        if (!student) {
          return;
        }

        const [parentLinked, latestRow] =
          await Promise.all([
            studentService.hasParentLink(
              student.id,
            ),
            student.id.startsWith("local-")
              ? Promise.resolve(null)
              : studentService.getStudent(
                  student.id,
                ),
          ]);

        const next: StudentProfile = {
          ...student,
          nickname:
            latestRow?.display_name ??
            student.nickname,
          parentLinked,
          accountType:
            parentLinked
              ? "parent"
              : "guest",
        };

        await saveStudent(next);
        set({ student: next });
      },

      clearStudent: async () => {
        await Promise.all([
          AsyncStorage.removeItem(
            STORAGE_KEY,
          ),
          loadStudentLearningState(),
        ]);

        set({ student: null });
      },
    }),
  );