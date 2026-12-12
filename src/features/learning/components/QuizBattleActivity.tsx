import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { createAttemptId } from "../store/lessonSessionStore";
import type { QuestionResult } from "../types/questionResults";
import {
  speakLearningVoice,
  speakOptionThenFeedback,
  stopLearningVoice,
} from "../services/learningVoice";
import MimiCharacter from "./MimiCharacter";
import RewardToast from "./RewardToast";
import { ActivityButton, ActivityHeader, ActivityHint } from "./ui";
import { palette } from "../../../theme/theme";

type SubmitResult = {
  question: QuestionResult;
  canGoNext: boolean;
  becameCorrect: boolean;
  rewardAllowed: boolean;
};

type Props = {
  prompt: string;
  options: string[];
  answer: number;
  verifyAnswer?: (index: number, attemptId: string) => Promise<boolean>;
  optionImageUrls?: (string | undefined)[];
  questionImageUrl?: string;
  hint: string;
  locale?: string;
  attempts?: number;
  maxAttempts?: number;
  result?: QuestionResult;
  onSelectOption?: (index: number) => void;
  onSubmitAnswer?: (
    index: number,
    correct: boolean,
    attemptId?: string,
  ) => SubmitResult;
  onAttempt?: (correct: boolean) => void;
  onContinueUnlocked?: () => void;
  onRewardGranted?: () => void;
};

function clampMaxAttempts(value?: number) {
  if (!Number.isFinite(value)) {
    return 3;
  }

  return Math.max(
    1,
    Math.min(5, Math.round(value as number)),
  );
}

export default function QuizBattleActivity({
  prompt,
  options,
  answer,
  verifyAnswer,
  optionImageUrls,
  questionImageUrl,
  attempts = 0,
  hint,
  locale,
  maxAttempts = 3,
  result,
  onSelectOption,
  onSubmitAnswer,
  onAttempt,
  onContinueUnlocked,
  onRewardGranted,
}: Props) {
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isTablet = width >= 600;
  const limit = clampMaxAttempts(maxAttempts);

  const entrance = useRef(
    new Animated.Value(0),
  ).current;
  const shake = useRef(
    new Animated.Value(0),
  ).current;
  const successScale = useRef(
    new Animated.Value(1),
  ).current;

  const [selected, setSelected] =
    useState<number | null>(
      result?.selectedOption ?? null,
    );
  const [localAttempts, setLocalAttempts] =
    useState(result?.attemptsInRound ?? attempts);
  const [localStatus, setLocalStatus] = useState<
    QuestionResult["status"]
  >(result?.status ?? "unanswered");
  const [wrongOptions, setWrongOptions] =
    useState<number[]>([]);
  const [rewardVisible, setRewardVisible] =
    useState(false);

  const pending = useRef<{ index: number; id: string } | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  const [checking, setChecking] = useState(false);
  const [verificationError, setVerificationError] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const correct = localStatus === "correct";
  const canGoNext =
    correct || localAttempts >= limit;

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      friction: 6,
      tension: 55,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      void speakLearningVoice(prompt, { language: locale });
    }, 350);

    return () => {
      clearTimeout(timer);
      void stopLearningVoice();
    };
  }, [entrance, prompt, locale]);

  useEffect(() => {
    if (!result) {
      return;
    }

    setSelected(result.selectedOption ?? null);
    setLocalAttempts(result.attemptsInRound);
    setLocalStatus(result.status);
  }, [result]);

  const opacity = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });
  const translateY = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [24, 0],
  });
  const shakeX = shake.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-10, 0, 10],
  });

  const characterSize = isTablet ? 112 : width < 360 ? 84 : 92;

  const helperText = useMemo(() => {
    if (correct) {
      return "সঠিক উত্তর! এখন পরের ধাপে যেতে পারো।";
    }

    if (canGoNext) {
      return "চাইলে আবার চেষ্টা করো, অথবা পরের প্রশ্নে যাও।";
    }

    if (localAttempts > 0) {
      return hint || "প্রশ্নটি মন দিয়ে পড়ে আবার চেষ্টা করো।";
    }

    return "একটি উত্তর বেছে নিয়ে জমা দাও।";
  }, [
    canGoNext,
    correct,
    hint,
    localAttempts,
  ]);

  const runWrongAnimation = () => {
    shake.setValue(0);

    Animated.sequence([
      Animated.timing(shake, {
        toValue: 1,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: -1,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: 1,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: 0,
        duration: 70,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const runSuccessAnimation = () => {
    Animated.sequence([
      Animated.timing(successScale, {
        toValue: 1.08,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.spring(successScale, {
        toValue: 1,
        friction: 4,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const choose = (index: number) => {
    if (correct || busy.current || pending.current) {
      return;
    }

    setSelected(index);
    onSelectOption?.(index);
    void speakLearningVoice(options[index], { language: locale });
  };

  const submit = async () => {
    if (selected === null || correct || busy.current) {
      return;
    }

    let isCorrect = selected === answer;
    let attemptId: string | undefined;
    if (verifyAnswer) {
      const attempt = pending.current ?? { index: selected, id: createAttemptId() };
      pending.current = attempt;
      attemptId = attempt.id;
      busy.current = true;
      setChecking(true);
      setVerificationError(false);
      try {
        isCorrect = await verifyAnswer(attempt.index, attempt.id);
      } catch {
        if (mounted.current) setVerificationError(true);
        return;
      } finally {
        busy.current = false;
        if (mounted.current) setChecking(false);
      }
      if (!mounted.current) return;
      pending.current = null;
    }
    let nextAttempts = localAttempts + 1;
    let nextStatus: QuestionResult["status"] =
      isCorrect
        ? "correct"
        : nextAttempts >= limit
          ? "needs_retry"
          : "unanswered";
    let rewardAllowed = isCorrect;
    let continueUnlocked =
      isCorrect || nextAttempts >= limit;

    if (onSubmitAnswer) {
      const submitResult = onSubmitAnswer(
        selected,
        isCorrect,
        attemptId,
      );

      nextAttempts =
        submitResult.question.attemptsInRound;
      nextStatus = submitResult.question.status;
      rewardAllowed = submitResult.rewardAllowed;
      continueUnlocked = submitResult.canGoNext;
    } else {
      onAttempt?.(isCorrect);
    }

    setLocalAttempts(nextAttempts);
    setLocalStatus(nextStatus);

    if (isCorrect) {
      runSuccessAnimation();

      if (rewardAllowed) {
        setRewardVisible(true);
        onRewardGranted?.();
      }

      if (continueUnlocked) {
        onContinueUnlocked?.();
      }

      void speakOptionThenFeedback(
        options[selected],
        "সঠিক উত্তর! দারুণ করেছো।",
      );
      return;
    }

    setWrongOptions((current) =>
      current.includes(selected)
        ? current
        : [...current, selected],
    );
    runWrongAnimation();

    if (continueUnlocked) {
      onContinueUnlocked?.();
    }

    const feedback = continueUnlocked
      ? "এই প্রশ্নটি পরে আবার চেষ্টা করব। চাইলে এখন আবার চেষ্টা করো, অথবা পরের প্রশ্নে যাও।"
      : `${hint || "ইঙ্গিত দেখে আবার চেষ্টা করো।"}`;

    void speakOptionThenFeedback(
      options[selected],
      feedback,
    );
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <RewardToast
        visible={rewardVisible}
        title="দারুণ!"
        message="সঠিক উত্তর"
        stars={1}
        onHidden={() =>
          setRewardVisible(false)
        }
      />

      <ActivityHeader
        icon="⚔️"
        subtitle="মজার কুইজ"
        title="সঠিক উত্তর খুঁজে নাও"
        attempts={localAttempts}
        maxAttempts={limit}
      />

      <View style={styles.stage}>
        <MimiCharacter
          emotion={
            correct
              ? "celebrate"
              : selected !== null
                ? "talking"
                : "happy"
          }
          size={characterSize}
        />

        <Animated.View
          style={[
            styles.questionCard,
            correct &&
              styles.questionCardCorrect,
            {
              transform: [
                { translateX: shakeX },
                { scale: successScale },
              ],
            },
          ]}
        >
          <View style={styles.questionTop}>
            <View style={styles.questionCopy}>
              <Text style={styles.questionLabel}>
                প্রশ্ন
              </Text>
              <Text style={styles.questionHelper}>
                উত্তর বেছে নিয়ে জমা দাও
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="প্রশ্নটি শুনি"
              onPress={() =>
                void speakLearningVoice(prompt, { language: locale })
              }
              style={({ pressed }) => [
                styles.listenButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.listenIcon}>
                🔊
              </Text>
              {!isSmallPhone ? (
                <Text style={styles.listenText}>
                  শুনি
                </Text>
              ) : null}
            </Pressable>
          </View>

          <Text
            style={[
              styles.question,
              isTablet && styles.questionTablet,
            ]}
          >
            {prompt}
          </Text>
          {questionImageUrl ? <Image source={{ uri: questionImageUrl }} style={{ width: "100%", height: 150 }} resizeMode="contain" /> : null}
        </Animated.View>
      </View>

      <View style={styles.optionList}>
        {options.map((option, index) => {
          const isSelected = selected === index;
          const isCorrectOption =
            correct && index === (verifyAnswer ? selected : answer);
          const wasWrong =
            wrongOptions.includes(index);

          return (
            <Pressable
              key={`${option}-${index}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled: correct || checking || verificationError }}
              disabled={correct || checking || verificationError}
              onPress={() => choose(index)}
              style={({ pressed }) => [
                styles.option,
                isSelected &&
                  styles.optionSelected,
                wasWrong &&
                  !isSelected &&
                  styles.optionPreviouslyWrong,
                isCorrectOption &&
                  styles.optionCorrect,
                pressed &&
                  !correct &&
                  styles.optionPressed,
              ]}
            >
              <View
                style={[
                  styles.optionLetter,
                  isSelected &&
                    styles.optionLetterSelected,
                  isCorrectOption &&
                    styles.optionLetterCorrect,
                ]}
              >
                <Text
                  style={[
                    styles.optionLetterText,
                    (isSelected ||
                      isCorrectOption) &&
                      styles.optionLetterTextActive,
                  ]}
                >
                  {isCorrectOption
                    ? "✓"
                    : String.fromCharCode(
                        65 + index,
                      )}
                </Text>
              </View>

              <Text
                style={[
                  styles.optionText,
                  isCorrectOption &&
                    styles.optionTextCorrect,
                ]}
              >
                {option}
              </Text>

              {optionImageUrls?.[index] ? <Image source={{ uri: optionImageUrls[index] }} style={{ width: 72, height: 72 }} resizeMode="contain" /> : null}
              <Text style={styles.optionVoice}>
                🔊
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!correct ? (
        <ActivityButton
          title={checking ? "যাচাই হচ্ছে..." : verificationError ? "আবার যাচাই করো" : "জমা দাও"}
          variant="success"
          disabled={selected === null || checking}
          onPress={submit}
          style={styles.fullSubmitButton}
        />
      ) : null}

      {verificationError ? <Text accessibilityRole="alert">উত্তর যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করো।</Text> : null}
      <ActivityHint
        message={helperText}
        title={
          correct
            ? "সঠিক উত্তর!"
            : canGoNext
              ? "পরে আবার করব"
              : localAttempts > 0
                ? "মিমির ইঙ্গিত"
                : "প্রস্তুত?"
        }
        variant={correct ? "success" : canGoNext ? "retry" : "hint"}
        onListen={() =>
          void speakLearningVoice(helperText, { language: "bn-BD" })
        }
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    width: "100%",
    alignItems: "center",
  },
  header: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  headerIcon: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: palette.brand,
  },
  headerIconText: {
    fontSize: 22,
  },
  headerCopy: {
    flex: 1,
    marginLeft: 11,
  },
  eyebrow: {
    fontSize: 8,
    letterSpacing: 1.2,
    fontWeight: "900",
    color: "#958A9A",
  },
  title: {
    marginTop: 3,
    fontSize: 18,
    fontWeight: "900",
    color: "#2B252F",
  },
  titleTablet: {
    fontSize: 22,
  },
  attemptBadge: {
    minWidth: 58,
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 15,
    backgroundColor: "#EEE8F8",
  },
  attemptLabel: {
    fontSize: 7,
    fontWeight: "900",
    color: "#94889A",
  },
  attemptValue: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: "900",
    color: "#7653BD",
  },
  progressTrack: {
    width: "100%",
    height: 8,
    overflow: "hidden",
    marginTop: 12,
    borderRadius: 4,
    backgroundColor: "#E7E1EA",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: palette.brand,
  },
  stage: { width: "100%", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, padding: 8, borderRadius: 24, backgroundColor: "#E5DBFA", overflow: "hidden" },
  optionCard:{
     minHeight:62,
     borderRadius:24,
     paddingHorizontal:18,

     backgroundColor:"#FFFFFF",

     borderWidth:2,
     borderColor:"#E8E2EA",

     flexDirection:"row",
     alignItems:"center"
},

  questionCard: { flex: 1, minWidth: 0, padding: 12,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#E8E2EA", },

  questionCardCorrect: {
    borderColor: "#78C96A",
    backgroundColor: "#F5FFF2",
  },
  questionTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  questionCopy: {
    flex: 1,
  },
  questionLabel: {
    fontSize: 8,
    letterSpacing: 1.1,
    fontWeight: "900",
    color: "#8D8292",
  },
  questionHelper: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: "700",
    color: "#77707C",
  },
  listenButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: "#EAF5FF",
  },
  listenIcon: {
    fontSize: 14,
  },
  listenText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#287DA4",
  },
  question: {
    marginTop: 12,
    fontSize: 21,
    lineHeight: 30,
    fontWeight: "900",
    color: "#29232C",
  },
  questionTablet: {
    fontSize: 26,
    lineHeight: 36,
  },
  optionList: {
    width: "100%",
    marginTop: 12,
    gap: 8,
  },
  option: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: "#E3DEE6",
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
  },
  optionSelected: {
    borderColor: "#58CC02",
    backgroundColor: "#E8F8D8",
  },
  optionPreviouslyWrong: {
    opacity: 0.62,
  },
  optionCorrect: {
    borderColor: "#6DBB61",
    backgroundColor: "#EFFBEA",
  },
  optionPressed: {
    transform: [{ scale: 0.99 }],
  },
  optionLetter: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#EEEAF1",
  },
  optionLetterSelected: {
    backgroundColor: palette.brand,
  },
  optionLetterCorrect: {
    backgroundColor: "#68B75C",
  },
  optionLetterText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#625A66",
  },
  optionLetterTextActive: {
    color: "#FFFFFF",
  },
  optionText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 22,
    fontWeight: "900",
    color: "#2B2630",
    textAlign: "center",
    lineHeight: 32,
  },
  optionTextCorrect: {
    color: "#317A2A",
  },
  optionVoice: {
    marginLeft: 8,
    fontSize: 16,
  },
  fullSubmitButton: {
    width: "100%",
    alignSelf: "stretch",
    minHeight: 56,
    marginTop: 12,
    borderRadius: 28,
  },
  submitButton: {
    height: 60,
    borderRadius: 30,
    backgroundColor: "#58CC02",

    alignItems: "center",
    justifyContent: "center",
  },
  submitButtonDisabled: {
    backgroundColor: "#C9C3CE",
  },
  submitText: {
    fontSize: 17,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  feedbackCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginTop: 13,
    padding: 12,
    borderRadius: 18,
    backgroundColor: "#FFF4D5",
  },
  feedbackSuccess: {
    backgroundColor: "#E7F8E3",
  },
  feedbackRetry: {
    backgroundColor: "#F0E9FF",
  },
  feedbackIcon: {
    fontSize: 24,
  },
  feedbackCopy: {
    flex: 1,
    marginLeft: 10,
  },
  feedbackTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#4B404F",
  },
  feedbackText: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    color: "#625866",
  },
  feedbackListen: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    backgroundColor: "#FFFFFF",
  },
  pressed: {
    opacity: 0.88,
  },
  successBox:{
    backgroundColor:"#E8F8D8",
    borderRadius:20,
    padding:15
}
});
