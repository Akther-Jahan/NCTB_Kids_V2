import { bengaliNumber } from "../../../utils/bengaliNumber";
import { collectImageUrls, prefetchLessonImages } from "../services/imagePrefetch";
import ProgressSyncNotice from "../components/ui/ProgressSyncNotice";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Platform,
  StatusBar,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import Button from "../../../components/ui/Button";
import ConfirmSheet from "../../../components/ui/ConfirmSheet";
import MimiHint from "../../../components/ui/MimiHint";
import ProgressBar from "../../../components/ui/ProgressBar";
import { palette } from "../../../theme/theme";
import { feedback } from "../../../utils/feedback";
import { isSupabaseConfigured } from "../../../config/supabase";
import type { ScreenProps } from "../../../navigation/routes";
import { useGamificationStore } from "../../gamification/store/gamificationStore";
import { useStudentStore } from "../../student/store/studentStore";
import AudioStoryActivity from "../components/AudioStoryActivity";
import AnimatedStoryActivity from "../components/AnimatedStoryActivity";
import DragGameActivity from "../components/DragGameActivity";
import NumberOrderingActivity from "../components/NumberOrderingActivity";
import { getNumberOrdering } from "../utils/numberOrdering";
import FlashcardActivity from "../components/FlashcardActivity";
import { ImageLessonActivity } from "../components/ImageLessonActivity";
import LetterActivity from "../components/LetterActivity";
import MatchingActivity from "../components/MatchingActivity";
import MimiIntroActivity from "../components/MimiIntroActivity";
import PictureChoiceActivity from "../components/PictureChoiceActivity";
import QuizBattleActivity from "../components/QuizBattleActivity";
import TapCards from "../components/TapActivity";
import UniversalPuzzleActivity from "../components/UniversalPuzzleActivity";
import UniversalMatchingActivity from "../components/UniversalMatchingActivity";
import { VideoActivity } from "../components/VideoActivity";
import VoiceActivity from "../components/VoiceActivity";
import WordBuildActivity from "../components/WordBuildActivity";
import type { Activity } from "../data/curriculum";
import { useCurriculumChapter } from "../hooks/useCurriculumChapter";
import {
  speakLearningVoice,
  speakQuizSummary,
  stopLearningVoice,
} from "../services/learningVoice";
import { submitQuizAnswer } from "../services/progressService";
import { progressQueue } from "../storage/progressQueue";
import { flushPendingProgress } from "../services/syncService";
import {
  DEFAULT_QUIZ_MAX_ATTEMPTS,
  type SubmitQuestionAnswerResult,
  useLessonSessionStore,
} from "../store/lessonSessionStore";
import {
  summarizeQuestionResults,
  type QuestionResult,
  type QuizSummary,
} from "../types/questionResults";
import {
  clampMaxAttempts,
  type ActivityAttemptResult,
} from "../types/attemptPolicy";

const EMPTY_SUMMARY: QuizSummary = {
  total: 0,
  correct: 0,
  needsRetry: 0,
  unanswered: 0,
  totalAttempts: 0,
};

function isQuizActivity(activity: Activity) {
  return activity.type === "quiz" || activity.type === "choice";
}

// These activities already render their own heading and voice control.
function hasOwnActivityHeader(activity: Activity) {
  return isQuizActivity(activity) ||
    activity.type === "matching" ||
    activity.type === "universal_matching" ||
    activity.type === "picture_choice" ||
    activity.type === "word_build" ||
    activity.type === "tap" ||
    activity.type === "snippet" ||
    activity.type === "universal_puzzle" ||
    activity.type === "drag_game";
}

function LessonSafeArea({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const androidTop = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={[styles.safe, { paddingTop: Math.max(insets.top, androidTop, Platform.OS === "android" ? 44 : 0) }]}
    >
      {children}
    </SafeAreaView>
  );
}

function isAttemptBasedActivity(activity: Activity) {
  if (activity.type === "drag_game") return getNumberOrdering(activity.prompt, activity.items) !== null;
  return (
    activity.type === "quiz" ||
    activity.type === "choice" ||
    activity.type === "word_build" ||
    activity.type === "matching" ||
    activity.type === "universal_matching" ||
    activity.type === "picture_choice" ||
    activity.type === "universal_puzzle"
  );
}

function activityMaxAttempts(activity: Activity) {
  switch (activity.type) {
    case "quiz":
    case "choice":
    case "word_build":
    case "matching":
    case "universal_matching":
    case "picture_choice":
    case "universal_puzzle":
      return clampMaxAttempts(
        activity.maxAttempts ?? DEFAULT_QUIZ_MAX_ATTEMPTS,
      );
    default:
      return DEFAULT_QUIZ_MAX_ATTEMPTS;
  }
}

function requiresCompletion(_activity: Activity) {
  return true;
}

function activityInstruction(activity: Activity) {
  switch (activity.type) {
    case "intro":
    case "snippet":
    case "video":
      return activity.title;
    case "audio_story":
      return activity.text;
    case "image_lesson":
      return activity.instruction;
    case "letter":
      return `${activity.letter}। ${activity.sound}`;
    case "picture_choice":
      return activity.question;
    case "quiz":
      return activity.question;
    case "universal_puzzle":
      return (
        activity.voiceText ||
        activity.prompt ||
        activity.expression ||
        activity.pattern ||
        activity.sequenceText ||
        activity.statement ||
        "ধাঁধা"
      );
    default:
      return activity.prompt;
  }
}

function activityLocale(activity: Activity) {
  switch (activity.type) {
    case "audio_story":
    case "snippet":
    case "letter":
    case "word_build":
    case "tap":
    case "flashcard":
    case "voice":
    case "matching":
    case "universal_matching":
    case "picture_choice":
    case "drag_game":
    case "universal_puzzle":
    case "choice":
    case "quiz":
      return activity.locale;
    default:
      return undefined;
  }
}

function activityLabel(activity: Activity) {
  switch (activity.type) {
    case "intro":
      return ["👋", "শুরু করি"] as const;
    case "snippet":
      return ["📖", "গল্প"] as const;
    case "audio_story":
      return ["🎧", "শুনে শিখি"] as const;
    case "image_lesson":
      return activity.imageUrl
        ? (["🖼️", "ছবি দেখে শিখি"] as const)
        : (["✨", "শিখে নিই"] as const);
    case "video":
      return ["▶️", "ভিডিও"] as const;
    case "letter":
      return ["🔤", "অক্ষর"] as const;
    case "word_build":
      return ["🧩", "শব্দ বানাই"] as const;
    case "tap":
      return ["👆", "চাপ দিয়ে শিখি"] as const;
    case "flashcard":
      return ["🃏", "কার্ড"] as const;
    case "voice":
      return ["🎤", "বলে শিখি"] as const;
    case "matching":
      return ["🔗", "মিল খুঁজি"] as const;
    case "universal_matching":
      return ["🔗", "মিল খুঁজি"] as const;
    case "picture_choice":
      return activity.options.some((option) => option.imageUrl || option.emoji)
        ? (["🔍", "ছবি চিনি"] as const)
        : (["✅", "সঠিকটি বেছে নিই"] as const);
    case "drag_game":
      return ["🎯", "খেলা"] as const;
    case "universal_puzzle":
      return ["🧠", "পাজল"] as const;
    case "choice":
      return ["❓", "প্রশ্ন"] as const;
    case "quiz":
      return ["🏆", "কুইজ"] as const;
  }
}

export default function LessonPlayerScreenV2({
  navigation,
  route,
}: ScreenProps<"Lesson">) {
  const chapterId = route.params.chapterId;
  const retryIncomplete = route.params.retryIncomplete === true;
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;
  const maxWidth = isTablet ? 820 : 620;
  const sidePadding = width < 360 ? 10 : isTablet ? 28 : 14;

  const { chapter, loading, error, retry, fromCache } = useCurriculumChapter(chapterId);
  const student = useStudentStore((state) => state.student);
  const completeChapter = useGamificationStore(
    (state) => state.completeChapter,
  );
  const addBadge = useGamificationStore((state) => state.addBadge);
  const awardStars = useGamificationStore((state) => state.awardStars);

  const session = useLessonSessionStore((state) => state.sessions[chapterId]);
  const startOrResume = useLessonSessionStore((state) => state.startOrResume);
  const startFreshRun = useLessonSessionStore((state) => state.startFreshRun);
  const saveStep = useLessonSessionStore((state) => state.setStep);
  const markActivityComplete = useLessonSessionStore(
    (state) => state.markActivityComplete,
  );
  const selectQuestionOption = useLessonSessionStore(
    (state) => state.selectQuestionOption,
  );
  const submitQuestionAnswer = useLessonSessionStore(
    (state) => state.submitQuestionAnswer,
  );
  const markQuestionRewardGranted = useLessonSessionStore(
    (state) => state.markQuestionRewardGranted,
  );
  const resetRetryQuestions = useLessonSessionStore(
    (state) => state.resetRetryQuestions,
  );
  const resetQuestionForRetry = useLessonSessionStore(
    (state) => state.resetQuestionForRetry,
  );
  const clearSession = useLessonSessionStore((state) => state.clearSession);

  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [retryActivityIds, setRetryActivityIds] = useState<string[] | null>(
    null,
  );
  const [result, setResult] = useState({ score: 100, summary: EMPTY_SUMMARY, bonusStars: 0 });
  const [cloudSyncPending, setCloudSyncPending] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [hintNonce, setHintNonce] = useState(0);
  const buzzedFor = useRef<string | null>(null);
  const finishing = useRef(false);

  const allActivities = chapter?.activities ?? [];
  const quizIds = useMemo(
    () => allActivities.filter(isQuizActivity).map((item) => item.id),
    [allActivities],
  );
  const gradedActivityIds = useMemo(
    () => allActivities.filter(isAttemptBasedActivity).map((item) => item.id),
    [allActivities],
  );
  const cloudQuizIds = useMemo(
    () =>
      allActivities
        .filter((item) => item.type === "quiz")
        .map((item) => item.id),
    [allActivities],
  );
  const runActivities = useMemo(() => {
    if (!retryActivityIds) return allActivities;
    const ids = new Set(retryActivityIds);
    return allActivities.filter((item) => ids.has(item.id));
  }, [allActivities, retryActivityIds]);

  useEffect(() => {
    if (!chapter) return;

    const previousSession =
      useLessonSessionStore.getState().sessions[chapterId];
    const restored =
      !retryIncomplete && previousSession?.lessonCompletedAt
        ? startFreshRun(chapterId)
        : startOrResume(chapterId);

    if (retryIncomplete) {
      const ids = resetRetryQuestions(chapterId);
      if (ids.length > 0) {
        setRetryActivityIds(ids);
        setStep(0);
        setFinished(false);
        return;
      }
    }

    if (!retryIncomplete && student?.id) {
      useLessonSessionStore.getState().rememberLesson(
        chapterId, student.id, chapter.title, chapter.activities.length,
      );
    }

    setRetryActivityIds(null);
    setStep(
      Math.min(restored.step, Math.max(0, chapter.activities.length - 1)),
    );
    setFinished(false);
  }, [
    chapter,
    chapterId,
    resetRetryQuestions,
    retryIncomplete,
    student?.id,
    startFreshRun,
    startOrResume,
  ]);

  useEffect(
    () => () => {
      void stopLearningVoice();
    },
    [],
  );

  const activity = runActivities[step];
  const prefetchUrls = useMemo(() => {
    if (finished || !activity) return [];
    const current = collectImageUrls(activity);
    // Flashcards reveal one image at a time; warm the remaining cards first.
    const remaining = activity.type === "flashcard" ? current.slice(1) : [];
    return [...new Set([...remaining, ...collectImageUrls(runActivities.slice(step + 1, step + 3))])].slice(0, 12);
  }, [activity, finished, runActivities, step]);
  const prefetchKey = JSON.stringify(prefetchUrls);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void prefetchLessonImages(JSON.parse(prefetchKey) as string[], () => cancelled);
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [prefetchKey, chapterId, step]);
  const completedActivityIds = session?.completedActivityIds ?? [];
  const questionResults = session?.questionResults ?? {};
  const questionResult = activity ? questionResults[activity.id] : undefined;
  const currentMaxAttempts = activity
    ? activityMaxAttempts(activity)
    : DEFAULT_QUIZ_MAX_ATTEMPTS;
  const attemptGateUnlocked = Boolean(
    activity &&
    isAttemptBasedActivity(activity) &&
    questionResult &&
    (questionResult.status === "correct" ||
      questionResult.attemptsInRound >= currentMaxAttempts),
  );
  const activityComplete = activity
    ? !requiresCompletion(activity) ||
      completedActivityIds.includes(activity.id) ||
      attemptGateUnlocked
    : false;
  const progress = runActivities.length
    ? ((step + (activityComplete ? 1 : 0)) / runActivities.length) * 100
    : 0;

  // Remember whether a step was already complete when it opened, so we only
  // buzz when the child finishes it NOW (not when resuming or going back).
  useEffect(() => {
    buzzedFor.current = activity && activityComplete ? activity.id : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity?.id]);

  useEffect(() => {
    if (!activity || !activityComplete) return;
    if (buzzedFor.current === activity.id) return;
    buzzedFor.current = activity.id;
    feedback.success();
  }, [activity, activityComplete]);

  const showHint = (message: string) => {
    feedback.warning();
    setHint(message);
    setHintNonce((n) => n + 1);
    void speakLearningVoice(message);
  };

  // Ask before leaving only when there is progress to lose.
  const requestExit = () => {
    if (step > 0 || activityComplete || completedActivityIds.length > 0) {
      setConfirmExit(true);
    } else {
      navigation.goBack();
    }
  };

  const moveToStep = (nextStep: number) => {
    setStep(nextStep);
    if (!retryActivityIds) saveStep(chapterId, nextStep);
    void stopLearningVoice();
  };

  const currentSummary = () =>
    summarizeQuestionResults(
      gradedActivityIds,
      useLessonSessionStore.getState().sessions[chapterId]?.questionResults ??
        {},
    );

  const currentQuizSummary = () =>
    summarizeQuestionResults(
      quizIds,
      useLessonSessionStore.getState().sessions[chapterId]?.questionResults ??
        {},
    );

  const showResult = (summary: QuizSummary, bonusStars = 0) => {
    const score = summary.total
      ? Math.round((summary.correct / summary.total) * 100)
      : 100;
    setResult({ score, summary, bonusStars });
    setFinished(true);

    if (student?.classLevel === 1) {
      void speakQuizSummary({
        total: summary.total,
        correct: summary.correct,
        remaining: summary.needsRetry + summary.unanswered,
      });
    }
  };

  const finishRun = async () => {
    if (!chapter) return;

    const summary = currentSummary();
    const quizSummary = currentQuizSummary();
    const allQuizCorrect =
      quizSummary.total === 0 || quizSummary.correct === quizSummary.total;
    const score = summary.total
      ? Math.round((summary.correct / summary.total) * 100)
      : 100;
    const chapterBonusStars = score >= 90 ? 3 : score >= 70 ? 2 : 1;

    setCloudSyncPending(false);
    if (student && isSupabaseConfigured && !student.id.startsWith("local-")) {
      try {
        const session = useLessonSessionStore.getState().sessions[chapterId];
        if (session?.resume?.studentId && session.resume.studentId !== student.id) {
          throw new Error("Lesson belongs to another student");
        }
        const results = Object.fromEntries(cloudQuizIds.flatMap(id => {
          const result = session?.questionResults[id];
          return result ? [[id, result] as const] : [];
        }));
        await progressQueue.enqueue({ studentId: student.id, chapterId: chapter.id,
          questionIds: cloudQuizIds, results, complete: allQuizCorrect });
        setCloudSyncPending(true);
        void flushPendingProgress(student.id);
      } catch (error) {
        if (__DEV__) console.log("Could not save pending progress", error);
        showHint("ফলাফল সংরক্ষণ করা যায়নি। আবার শেষ করার চেষ্টা করো।");
        return;
      }
    }

    let bonusStars = 0;
    if (!retryActivityIds) {
      const newlyCompleted = completeChapter({
        chapterId: chapter.id,
        nextChapterId: chapter.nextChapterId,
        starsEarned: chapterBonusStars,
        quizScore: score,
      });
      if (newlyCompleted) bonusStars = chapterBonusStars;
      if (chapter.title === "আমার পরিচয়") addBadge("identity_expert");
      clearSession(chapterId);
    }

    showResult(summary, bonusStars);
  };

  const next = async () => {
    if (!activity) return;

    if (!activityComplete) {
      showHint(
        isAttemptBasedActivity(activity)
          ? `উত্তর জমা দাও। ${bengaliNumber(currentMaxAttempts)} বার চেষ্টা করার পরও না হলে পরের ধাপ নিজে থেকেই খুলে যাবে।`
          : "এই শেখার কাজটি শেষ করলে পরের ধাপে যেতে পারবে।",
      );
      return;
    }

    if (step < runActivities.length - 1) {
      moveToStep(step + 1);
      return;
    }

    if (finishing.current) return;
    finishing.current = true;
    try { await finishRun(); } finally { finishing.current = false; }
  };

  const retryRemaining = () => {
    const ids = resetRetryQuestions(chapterId);
    if (!ids.length) return;
    setRetryActivityIds(ids);
    setStep(0);
    setFinished(false);
  };

  const retryAllQuiz = () => {
    for (const id of quizIds) {
      resetQuestionForRetry(chapterId, id, true);
    }
    setRetryActivityIds(quizIds);
    setStep(0);
    setFinished(false);
  };

  if (loading) {
    return <StateView emoji="⏳" title="পাঠ লোড হচ্ছে..." loading />;
  }

  if (error) {
    return (
      <StateView
        emoji="⚠️"
        title="পাঠটি লোড করা যায়নি"
        helper={error}
        button="আবার চেষ্টা করি"
        onPress={retry}
      />
    );
  }

  if (!chapter || !activity) {
    return (
      <StateView
        emoji="📭"
        title="কোনো অনুশীলন পাওয়া যায়নি"
        button="পাঠের তালিকায় ফিরি"
        onPress={() => navigation.goBack()}
      />
    );
  }

  if (finished) {
    const remaining = result.summary.needsRetry + result.summary.unanswered;
    return (
      <LessonSafeArea>
        <ScrollView
          key={`result-${chapterId}`}
          style={styles.scroll}
          contentOffset={{ x: 0, y: 0 }}
          contentContainerStyle={[
            styles.resultScroll,
            { paddingHorizontal: sidePadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.resultCard, { maxWidth }]}>
            <Image
              source={require("../../../../assets/characters/mimi/waving.png")}
              style={styles.resultMimi}
              resizeMode="contain"
            />
            <Text style={styles.celebration}>{remaining === 0 ? "🎉 🏆 🎉" : "🌟 💪 🌟"}</Text>
            <Text style={styles.resultTitle}>{remaining === 0 ? "অসাধারণ!" : "দারুণ চেষ্টা!"}</Text>
            <Text style={styles.resultSubtitle}>
              {remaining === 0 ? "তুমি পাঠটি শেষ করেছো!" : "চলো, বাকি অনুশীলনগুলো আবার করি।"}
            </Text>

            <View style={styles.scoreBadge} accessibilityLabel={`শেখার দক্ষতা ${bengaliNumber(result.score)}%`}>
              {Array.from({ length: 100 }, (_, i) => {
                const angle = i * Math.PI * 2 / 100 - Math.PI / 2;
                return <View key={i} pointerEvents="none" style={{ position: "absolute", width: 8, height: 5, borderRadius: 1, left: 60 + 60 * Math.cos(angle), top: 61.5 + 60 * Math.sin(angle), backgroundColor: i < result.score ? "#2E9E3A" : "#DFF5DB", transform: [{ rotate: `${i * 3.6 - 90}deg` }] }} />;
              })}
              <Text style={styles.scoreBig}>{bengaliNumber(result.score)}%</Text>
              <Text style={styles.scoreCaption}>শেখার দক্ষতা</Text>
            </View>
            {result.bonusStars > 0 ? <Text style={styles.starReward}>+{bengaliNumber(result.bonusStars)} ⭐ নতুন পুরস্কার</Text> : null}
            <View style={styles.resultGrid}>
              <ResultStat label="মোট অনুশীলন" value={result.summary.total} />
              <ResultStat label="সঠিক" value={result.summary.correct} />
              <ResultStat label="আবার করতে হবে" value={remaining} />
              <ResultStat
                label="আগেরসহ মোট চেষ্টা"
                value={result.summary.totalAttempts}
              />
            </View>

            <Text style={{ color: "#756D79", fontSize: 12, marginTop: 8, textAlign: "center" }}>এই পাঠে বর্তমান রাউন্ডের চেষ্টা: {String(result.summary.roundAttempts ?? 0).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)])}</Text>
            {cloudSyncPending ? <ProgressSyncNotice showSynced compact /> : null}

            <Pressable
              onPress={() =>
                void speakQuizSummary({
                  total: result.summary.total,
                  correct: result.summary.correct,
                  remaining,
                })
              }
              style={styles.voiceButton}
            >
              <Text style={styles.voiceButtonText}>🔊 ফলাফল শুনি</Text>
            </Pressable>

            {remaining > 0 ? (
              <Pressable
                onPress={retryRemaining}
                style={styles.primaryResultButton}
              >
                <Text style={styles.primaryResultText}>
                  🔁 বাকি {bengaliNumber(remaining)}টি আবার করি
                </Text>
              </Pressable>
            ) : null}

            {remaining === 0 && chapter.nextChapterId && !retryActivityIds && useGamificationStore.getState().unlockedChapterIds.includes(chapter.nextChapterId) ? (
              <Pressable style={styles.primaryResultButton} onPress={() => {
                void stopLearningVoice();
                navigation.replace("Lesson", { chapterId: chapter.nextChapterId! });
              }}>
                <Text style={styles.primaryResultText}>পরের পাঠ শিখি →</Text>
              </Pressable>
            ) : null}

            {quizIds.length > 0 ? (
              <Pressable
                onPress={retryAllQuiz}
                style={styles.secondaryResultButton}
              >
                <Text style={styles.secondaryResultText}>
                  ↻ পুরো কুইজ আবার করি
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.secondaryResultButton}
            >
              <Text style={styles.secondaryResultText}>
                📚 পাঠের তালিকায় ফিরি
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </LessonSafeArea>
    );
  }

  const [icon, label] = activityLabel(activity);
  const instruction = activityInstruction(activity);

  return (
    <LessonSafeArea>
      <View style={styles.page}>
        <View style={[styles.top, { paddingHorizontal: sidePadding }]}>
          <View style={[styles.maxWidth, { maxWidth }]}>
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="পাঠ থেকে বের হও"
                hitSlop={8}
                onPress={requestExit}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>×</Text>
              </Pressable>
              <View style={styles.headerCopy}>
                <Text style={styles.chapterTitle} numberOfLines={1}>
                  {retryActivityIds
                    ? `${chapter.title} • আবার অনুশীলন`
                    : chapter.title}
                </Text>
                <Text style={styles.stepText}>
                  ধাপ {bengaliNumber(step + 1)} / {bengaliNumber(runActivities.length)}
                </Text>
              </View>
              {activityComplete ? (
                <View
                  accessible
                  accessibilityLabel="এই ধাপ শেষ হয়েছে"
                  style={styles.doneBadge}
                >
                  <Text style={styles.doneBadgeText}>✓</Text>
                </View>
              ) : (
                <View style={styles.headerSpacer} />
              )}
            </View>
            <ProgressBar
              value={progress}
              steps={runActivities.length}
              accessibilityLabel={`ধাপ ${bengaliNumber(step + 1)} / ${bengaliNumber(runActivities.length)}`}
            />
          </View>
        </View>

        <ScrollView
          key={`${chapterId}-${retryActivityIds ? "retry" : "lesson"}-${step}-${activity.id}`}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: sidePadding },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.activityCard, { maxWidth }, hasOwnActivityHeader(activity) && styles.compactActivityCard]}>
            {fromCache ? (
              <Text style={{ color: "#5B3D9C", fontSize: 14, marginBottom: 8, textAlign: "center" }}>
                📚 সংরক্ষিত পাঠ • কিছু ছবি বা ভিডিও নাও চলতে পারে।
              </Text>
            ) : null}
            {!hasOwnActivityHeader(activity) ? (
              <>
                <View style={styles.activityHeader}>
                  <View style={styles.activityMeta}>
                    <View style={styles.iconCircle}>
                      <Text style={styles.icon}>{icon}</Text>
                    </View>
            
                    <View>
                      <Text style={styles.activityLabel}>
                        {label}
                      </Text>
                    </View>
                  </View>
            
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="নির্দেশনা শোনো"
                    onPress={() => {
                      feedback.tap();
            
                      void speakLearningVoice(instruction, {
                        language: activityLocale(activity),
                      });
                    }}
                    style={styles.listenButton}
                  >
                    <Text style={styles.listenText}>
                      🔊 শুনি
                    </Text>
                  </Pressable>
                </View>
            
                <View style={styles.divider} />
              </>
            ) : null}
            <ActivityRenderer
              key={`${retryActivityIds ? "retry" : "lesson"}-${activity.id}`}
              activity={activity}
              completed={completedActivityIds.includes(activity.id)}
              questionResult={questionResult}
              attempts={questionResult?.attemptsInRound ?? 0}
              maxAttempts={currentMaxAttempts}
              onComplete={() => markActivityComplete(chapterId, activity.id)}
              onActivityAttempt={(correct) => {
                const submitted = submitQuestionAnswer({
                  chapterId,
                  activityId: activity.id,
                  selectedOption: 0,
                  correct,
                  maxAttempts: currentMaxAttempts,
                });

                if (submitted.question.status === "correct") {
                  markActivityComplete(chapterId, activity.id);
                }

                return {
                  attemptsInRound: submitted.question.attemptsInRound,
                  canGoNext: submitted.canGoNext,
                  status: submitted.question.status,
                };
              }}
              onQuestionSelect={(index) =>
                selectQuestionOption(chapterId, activity.id, index)
              }
              studentId={student?.id}
              onQuestionSubmit={(index, correct, attemptId) => {
                const submitted = submitQuestionAnswer({
                  chapterId,
                  activityId: activity.id,
                  selectedOption: index,
                  attemptId,
                  correct,
                  maxAttempts: currentMaxAttempts,
                });
                if (submitted.question.status === "correct") {
                  markActivityComplete(chapterId, activity.id);
                }
                return submitted;
              }}
              onQuestionReward={() => {
                markQuestionRewardGranted(chapterId, activity.id);
                awardStars(1);
              }}
            />
          </View>
        </ScrollView>

        <View style={[styles.actionsWrap, { paddingHorizontal: sidePadding }]}>
          <View style={[styles.actions, { maxWidth }]}>
            <Button
              label="‹ আগে"
              variant="secondary"
              accessibilityLabel="আগের ধাপ"
              onPress={() => (step > 0 ? moveToStep(step - 1) : requestExit())}
              style={styles.backAction}
            />
            {/* softDisabled: looks inactive but stays tappable, so a child who
                taps it gets a Mimi hint instead of a dead button. */}
            <Button
              label={
                step === runActivities.length - 1 ? "শেষ করি ✓" : "পরের ধাপ →"
              }
              variant={activityComplete ? "success" : "primary"}
              size="large"
              softDisabled={!activityComplete}
              accessibilityHint={
                activityComplete ? undefined : "আগে কাজটি শেষ করো"
              }
              onPress={() => void next()}
              style={styles.nextAction}
            />
          </View>
        </View>

        <MimiHint
          message={hint}
          nonce={hintNonce}
          duration={5000}
          onHide={() => setHint(null)}
        />
      </View>

      <ConfirmSheet
        visible={confirmExit}
        title="এখনই বের হবে?"
        message="চিন্তা নেই! তুমি যেখানে ছিলে সেখান থেকেই আবার শুরু করতে পারবে।"
        cancelLabel="শিখতে থাকি"
        confirmLabel="বের হই"
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          void stopLearningVoice();
          navigation.goBack();
        }}
      />
    </LessonSafeArea>
  );
}

function ActivityRenderer({
  activity,
  completed,
  questionResult,
  attempts,
  maxAttempts,
  onComplete,
  onActivityAttempt,
  onQuestionSelect,
  studentId,
  onQuestionSubmit,
  onQuestionReward,
}: {
  activity: Activity;
  completed: boolean;
  questionResult?: QuestionResult;
  attempts: number;
  maxAttempts: number;
  onComplete: () => void;
  onActivityAttempt: (correct: boolean) => ActivityAttemptResult;
  onQuestionSelect: (index: number) => void;
  studentId?: string;
  onQuestionSubmit: (
    index: number,
    correct: boolean,
    attemptId?: string,
  ) => SubmitQuestionAnswerResult;
  onQuestionReward: () => void;
}) {
  switch (activity.type) {
    case "intro":
      return <MimiIntroActivity activity={activity} onComplete={onComplete} />;
    case "snippet":
      return (
        <AnimatedStoryActivity
          activity={{
            title: activity.title,
            data: {
              lines: activity.lines,
              speechText: activity.speechText,
              imageUrl: activity.imageUrl,
              locale: activity.locale,
              buttonText: "গল্প শেষ করি ✓",
            },
          }}
          onComplete={onComplete}
        />
      );
    case "audio_story":
      return (
        <AudioStoryActivity
          activity={{
            payload: {
              title: activity.title,
              text: activity.text,
              audio: activity.audio,
              locale: activity.locale,
              imageUrl: activity.imageUrl,
            },
          }}
          completed={completed}
          onComplete={onComplete}
        />
      );
    case "image_lesson":
      return (
        <ImageLessonActivity
          activity={{
            title: activity.title,
            instruction: activity.instruction,
            data: {
              image: activity.imageUrl,
              description: activity.instruction,
              sourceLabel: activity.sourceLabel,
            },
          }}
          completed={completed}
          onComplete={onComplete}
        />
      );
    case "video":
      return (
        <VideoActivity
          title={activity.title}
          url={activity.url}
          autoplay={activity.autoplay}
          completed={completed}
          onComplete={onComplete}
        />
      );
    case "letter":
      return (
        <LetterActivity
          activity={{
            title: "অক্ষর শিখি",
            data: {
              letter: activity.letter,
              sound: activity.sound,
              locale: activity.locale,
              examples: activity.examples,
            },
          }}
          onComplete={onComplete}
        />
      );
    case "word_build":
      return (
        <WordBuildActivity
          activity={{
            title: activity.letters.length > 0 && activity.letters.every(v => /^[0-9০-৯]+$/.test(v)) ? "সংখ্যা সাজাই" : "শব্দ বানাই",
            data: {
              prompt: activity.prompt,
              letters: activity.letters,
              answer: activity.answer,
              locale: activity.locale,
            },
          }}
          attempts={attempts}
          maxAttempts={maxAttempts}
          onAttempt={onActivityAttempt}
          onComplete={onComplete}
        />
      );
    case "tap":
      return (
        <TapCards
          activity={{
            payload: {
              prompt: activity.prompt,
              locale: activity.locale,
              items: activity.items,
            },
          }}
          onComplete={onComplete}
        />
      );
    case "flashcard":
      return (
        <FlashcardActivity
          activity={{
            payload: {
              prompt: activity.prompt,
              locale: activity.locale,
              cards: activity.cards,
            },
          }}
          onComplete={onComplete}
        />
      );
    case "voice":
      return (
        <VoiceActivity
          activity={{
            payload: {
              prompt: activity.prompt,
              word: activity.word,
              emoji: activity.emoji,
              locale: activity.locale,
              imageUrl: activity.imageUrl,
              audioUrl: activity.audioUrl,
            },
          }}
          onComplete={onComplete}
        />
      );
    case "matching":
      return (
        <MatchingActivity
          activity={{
            payload: {
              prompt: activity.prompt,
              locale: activity.locale,
              pairs: activity.pairs,
            },
          }}
          attempts={attempts}
          maxAttempts={maxAttempts}
          onAttempt={onActivityAttempt}
          onComplete={onComplete}
        />
      );
    case "universal_matching":
      return (
        <UniversalMatchingActivity
          activity={activity}
          attempts={attempts}
          maxAttempts={maxAttempts}
          onAttempt={onActivityAttempt}
          onComplete={onComplete}
        />
      );
    case "picture_choice":
      return (
        <PictureChoiceActivity
          activity={{
            title: "ছবি চিনে নেই",
            data: {
              question: activity.question,
              locale: activity.locale,
              options: activity.options,
              answer: activity.answer,
            },
          }}
          attempts={attempts}
          maxAttempts={maxAttempts}
          onAttempt={onActivityAttempt}
          onComplete={onComplete}
        />
      );
    case "drag_game": {
      const ordering = getNumberOrdering(activity.prompt, activity.items);
      if (ordering) return <NumberOrderingActivity ordering={ordering} prompt={activity.prompt} locale={activity.locale} completed={completed || questionResult?.status === "correct"} attempts={attempts} maxAttempts={maxAttempts} onAttempt={onActivityAttempt} />;
      return (
        <DragGameActivity
          activity={{
            payload: {
              prompt: activity.prompt,
              locale: activity.locale,
              items: activity.items,
            },
          }}
          onComplete={onComplete}
        />
      );
    }
    case "universal_puzzle":
      return (
        <UniversalPuzzleActivity
          activity={activity}
          completed={completed}
          attempts={attempts}
          maxAttempts={maxAttempts}
          onAttempt={onActivityAttempt}
          onComplete={onComplete}
        />
      );
    case "choice":
      return (
        <QuizBattleActivity
          prompt={activity.prompt}
          options={activity.options}
          answer={activity.answer}
          hint={activity.hint}
          locale={activity.locale}
          maxAttempts={maxAttempts}
          result={questionResult}
          onSelectOption={onQuestionSelect}
          onSubmitAnswer={onQuestionSubmit}
          onRewardGranted={onQuestionReward}
        />
      );
    case "quiz":
      return (
        <QuizBattleActivity
          prompt={activity.question}
          questionImageUrl={activity.questionImageUrl}
          optionImageUrls={activity.optionImageUrls}
          verifyAnswer={activity.remoteOptionIds ? async (index, attemptId) => {
            const optionId = activity.remoteOptionIds?.[index];
            if (!studentId || studentId.startsWith("local-") || !isSupabaseConfigured || !optionId || useStudentStore.getState().student?.id !== studentId) throw new Error("Student session unavailable");
            const correct = await submitQuizAnswer(studentId, activity.id, optionId, attemptId, null);
            if (useStudentStore.getState().student?.id !== studentId) throw new Error("Student changed");
            return correct;
          } : undefined}
          options={activity.options}
          answer={activity.answer}
          hint={activity.hint}
          locale={activity.locale}
          maxAttempts={maxAttempts}
          result={questionResult}
          onSelectOption={onQuestionSelect}
          onSubmitAnswer={onQuestionSubmit}
          onRewardGranted={onQuestionReward}
        />
      );
  }
}

function StateView({
  emoji,
  title,
  helper,
  loading,
  button,
  onPress,
}: {
  emoji: string;
  title: string;
  helper?: string;
  loading?: boolean;
  button?: string;
  onPress?: () => void;
}) {
  return (
    <LessonSafeArea>
      <View style={styles.stateView}>
        {loading ? (
          <ActivityIndicator size="large" color="#7653BD" />
        ) : (
          <Text style={styles.stateEmoji}>{emoji}</Text>
        )}
        <Text style={styles.stateTitle}>{title}</Text>
        {helper ? <Text style={styles.stateHelper}>{helper}</Text> : null}
        {button && onPress ? (
          <Pressable onPress={onPress} style={styles.primaryResultButton}>
            <Text style={styles.primaryResultText}>{button}</Text>
          </Pressable>
        ) : null}
      </View>
    </LessonSafeArea>
  );
}

function ResultStat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.resultStat}>
      <Text style={styles.resultStatValue}>{String(value).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)])}</Text>
      <Text style={styles.resultStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8F5FB" },
  page: { flex: 1, backgroundColor: "#F8F5FB" },
  maxWidth: { width: "100%", alignSelf: "center" },
  top: { paddingTop: 6, paddingBottom: 8 },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center" },
  closeButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  closeText: {
    marginTop: -3,
    fontSize: 31,
    fontWeight: "700",
    color: "#29242C",
  },
  headerCopy: { flex: 1, alignItems: "center", marginHorizontal: 8 },
  chapterTitle: {
    maxWidth: "100%",
    fontSize: 21,
    fontWeight: "900",
    color: palette.ink,
  },
  stepText: {
    marginTop: 3,
    fontSize: 15,
    fontWeight: "800",
    color: palette.inkSoft,
  },
  doneBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.successSoft,
  },
  doneBadgeText: {
    fontSize: 24,
    fontWeight: "900",
    color: palette.successDark,
  },
  headerSpacer: { width: 48, height: 48 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingTop: 4, paddingBottom: 16 },
  activityCard: {
    width: "100%",
    alignSelf: "center",
    padding: 15,
    borderWidth: 1,
    borderColor: "#E6E0E9",
    borderRadius: 30,
    backgroundColor: "#FFFFFF",
    elevation: 1,
  },
  compactActivityCard: { padding: 12 },
  activityHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  activityMeta: { flexDirection: "row", alignItems: "center" },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEE6FF",
  },
  icon: { fontSize: 23 },
  activityLabel: {
    marginLeft: 10,
    fontSize: 19,
    fontWeight: "900",
    color: palette.ink,
  },
  listenButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.infoSoft,
  },
  listenText: { fontSize: 16, fontWeight: "900", color: palette.info },
  divider: {
    height: 1,
    marginTop: 13,
    marginBottom: 16,
    backgroundColor: "#EEEAF0",
  },
  actionsWrap: {
    paddingTop: 9,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: "#ECE6EF",
    backgroundColor: "#F8F5FB",
  },
  actions: {
    width: "100%",
    minHeight: 64,
    alignSelf: "center",
    flexDirection: "row",
    gap: 10,
  },
  backAction: { flex: 1 },
  nextAction: { flex: 2 },
  resultScroll: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: 16,
  },
  resultCard: {
    width: "100%",
    alignItems: "center",
    padding: 22,
    borderRadius: 32,
    backgroundColor: "#FFFFFF",
    elevation: 2,
  },
  resultMimi: { width: 90, height: 90 },
  celebration: { fontSize: 25, textAlign: "center" },
  scoreBadge: { width: 128, height: 128, borderRadius: 64, backgroundColor: "#F5FFF2", alignItems: "center", justifyContent: "center", marginTop: 16 },
  scoreBig: { fontSize: 30, fontWeight: "900", color: "#1F7A2A" },
  scoreCaption: { fontSize: 13, fontWeight: "800", color: "#1F7A2A" },
  starReward: { marginTop: 8, fontSize: 18, fontWeight: "900", color: "#805500" },
  resultTitle: {
    marginTop: 4,
    fontSize: 25,
    fontWeight: "900",
    color: "#2B2630",
  },
  resultSubtitle: {
    marginTop: 6,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    color: "#756D79",
  },
  resultGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 20,
  },
  resultStat: {
    width: "48%",
    minHeight: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEE6FF",
  },
  resultStatValue: { fontSize: 23, fontWeight: "900", color: "#342D38" },
  resultStatLabel: {
    marginTop: 3,
    fontSize: 14,
    fontWeight: "800",
    color: "#7C7380",
  },
  masteryHeader: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
  },
  masteryLabel: { fontSize: 15, fontWeight: "900", color: "#625966" },
  masteryValue: { fontSize: 15, fontWeight: "900", color: "#7653BD" },
  masteryTrack: {
    width: "100%",
    height: 11,
    overflow: "hidden",
    marginTop: 7,
    borderRadius: 6,
    backgroundColor: "#E7E1EA",
  },
  masteryFill: { height: "100%", borderRadius: 6, backgroundColor: "#7653BD" },
  cloudNote: {
    width: "100%",
    marginTop: 14,
    padding: 13,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFF5D9",
  },
  cloudNoteIcon: { fontSize: 24 },
  cloudNoteCopy: { flex: 1 },
  cloudNoteTitle: { fontSize: 15, fontWeight: "900", color: "#4B424F" },
  cloudNoteText: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    color: "#786F7C",
  },
  voiceButton: {
    minHeight: 48,
    marginTop: 16,
    paddingHorizontal: 18,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EAF5FF",
  },
  voiceButtonText: { fontSize: 15, fontWeight: "900", color: "#287DA4" },
  primaryResultButton: {
    width: "100%",
    minHeight: 58,
    marginTop: 16,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#7653BD",
  },
  primaryResultText: { fontSize: 18, fontWeight: "900", color: "#FFFFFF" },
  secondaryResultButton: {
    width: "100%",
    minHeight: 54,
    marginTop: 9,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1EDF4",
  },
  secondaryResultText: { fontSize: 16, fontWeight: "900", color: "#4A424E" },
  stateView: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  stateEmoji: { fontSize: 44 },
  stateTitle: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
    color: "#2B2630",
  },
  stateHelper: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    color: "#756D79",
  },
});
