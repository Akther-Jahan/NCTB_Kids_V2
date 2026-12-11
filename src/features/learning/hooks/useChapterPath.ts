import { learningErrorMessage } from "../utils/learningError";
import { useEffect, useMemo, useState } from "react";

import { isSupabaseConfigured } from "../../../config/supabase";
import { env } from "../../../config/env";
import { getSubject } from "../data/curriculum";
import {
  getCachedPublishedChapters,
  type ChapterListItem,
} from "../services/curriculumService";

export type ChapterPathItem = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  nextChapterId?: string;
};

export function useChapterPath(classId: number, subjectId: string) {
  const localSubject = useMemo(
    () => getSubject(classId, subjectId),
    [classId, subjectId],
  );

  const [remoteChapters, setRemoteChapters] = useState<ChapterListItem[]>([]);

  const [loading, setLoading] = useState(env.USE_REMOTE_CURRICULUM);

  const [error, setError] = useState<string | null>(null);

  const [fromCache, setFromCache] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const localChapters = useMemo<ChapterPathItem[]>(
    () =>
      (localSubject?.chapters ?? []).map((chapter) => ({
        id: chapter.id,

        title: chapter.title,

        subtitle: chapter.subtitle,

        icon: chapter.icon,

        nextChapterId: chapter.nextChapterId,
      })),

    [localSubject],
  );

  useEffect(() => {
    let active = true;
    setFromCache(false);
    setRemoteChapters([]);
    setError(null);
    if (!env.USE_REMOTE_CURRICULUM) {
      setLoading(false);
    } else if (!isSupabaseConfigured) {
      setLoading(false);
      setError("অনলাইন পাঠ এখন প্রস্তুত নয়। একজন বড় মানুষের সাহায্য নাও।");
    } else {
      setLoading(true);
      void getCachedPublishedChapters(classId, subjectId)
        .then(({ data, fromCache: cached }) => {
          if (!active) return;
          setRemoteChapters(data);
          setFromCache(cached);
        })
        .catch((error: unknown) => {
          if (active) setError(learningErrorMessage(error, "পাঠের তালিকা এখন খুলতে পারছি না। আবার চেষ্টা করো।"));
        })
        .finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, [classId, subjectId, reloadKey]);

  const supabaseChapters = useMemo<ChapterPathItem[]>(
    () =>
      remoteChapters.map((chapter, index) => ({
        id: chapter.id,

        title: chapter.title_bn,

        subtitle: chapter.summary_bn ?? `পাঠ ${chapter.chapter_number}`,

        icon: chapter.chapter_number === 1 ? "⭐" : "📘",

        nextChapterId: remoteChapters[index + 1]?.id,
      })),

    [remoteChapters],
  );

  // Local lessons are available only when local mode is explicitly requested.
  // A release build must never hide a Supabase/RLS/configuration failure by
  // silently showing curriculum.ts content.
  const chapters = env.USE_REMOTE_CURRICULUM
    ? supabaseChapters
    : localChapters;
  const source = env.USE_REMOTE_CURRICULUM
    ? ("supabase" as const)
    : ("local" as const);

  return {
    subject: localSubject,

    chapters,

    loading,

    error,

    source,
    fromCache,

    retry: () => setReloadKey((v) => v + 1),
  };
}
