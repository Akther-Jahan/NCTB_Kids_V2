
import * as Speech from "expo-speech";

export type LearningVoiceOptions = {
  rate?: number;
  pitch?: number;
  language?: string;
  volume?: number;
  onStart?: () => void;
  onFinish?: () => void;
};

const DEFAULT_RATE = 0.76;
const DEFAULT_PITCH = 1.04;
const DEFAULT_LANGUAGE = "bn-BD";

let queue: Promise<void> = Promise.resolve();
let stopQueue: Promise<void> = Promise.resolve();
let generation = 0;
let finishActive: (() => void) | undefined;

function speakOne(
  text: string,
  expectedGeneration: number,
  options?: LearningVoiceOptions,
): Promise<void> {
  const clean = text.trim();

  if (!clean || expectedGeneration !== generation) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (watchdog !== undefined) clearTimeout(watchdog);
      if (finishActive === finish) {
        finishActive = undefined;
      }
      try { options?.onFinish?.(); } catch { /* UI callback must not block queue. */ }
      resolve();
    };

    finishActive = finish;
    // Allow long stories more time; release a stuck queue if native callbacks vanish.
    watchdog = setTimeout(() => {
      if (!settled && expectedGeneration === generation) void stopLearningVoice();
    }, Math.max(30000, clean.length * 250));

    try {
      Speech.speak(clean, {
        language: options?.language ?? DEFAULT_LANGUAGE,
        rate: options?.rate ?? DEFAULT_RATE,
        pitch: options?.pitch ?? DEFAULT_PITCH,
        volume: options?.volume ?? 1,
        onStart: () => {
          if (!settled && expectedGeneration === generation) {
            try { options?.onStart?.(); } catch { /* UI callback only. */ }
          }
        },
        onDone: finish,
        onStopped: finish,
        onError: finish,
      });
    } catch {
      finish();
    }
  });
}

function enqueue(
  text: string,
  expectedGeneration: number,
  options?: LearningVoiceOptions,
) {
  if (expectedGeneration !== generation) {
    return Promise.resolve();
  }

  const pendingStop = stopQueue;

  queue = queue
    .catch(() => undefined)
    .then(() => pendingStop)
    .then(() =>
      speakOne(text, expectedGeneration, options),
    );

  return queue;
}

export function stopLearningVoice(): Promise<void> {
  generation += 1;
  finishActive?.();
  queue = Promise.resolve();

  stopQueue = stopQueue.then(async () => {
    try {
      await Speech.stop();
    } catch {
      // Voice errors must not interrupt learning.
    }
  });

  return stopQueue;
}

export function queueLearningVoice(
  text: string,
  options?: LearningVoiceOptions,
) {
  return enqueue(text, generation, options);
}

export async function speakLearningVoice(
  text: string,
  options?: LearningVoiceOptions,
) {
  const stopping = stopLearningVoice();
  const expectedGeneration = generation;

  await stopping;

  return enqueue(text, expectedGeneration, options);
}

export async function speakOptionThenFeedback(
  optionText: string,
  feedbackText: string,
  options?: LearningVoiceOptions,
) {
  const stopping = stopLearningVoice();
  const expectedGeneration = generation;

  await stopping;

  await enqueue(
    optionText,
    expectedGeneration,
    options,
  );

  await enqueue(
    feedbackText,
    expectedGeneration,
    options,
  );
}

export async function speakQuizSummary({
  total,
  correct,
  remaining,
}: {
  total: number;
  correct: number;
  remaining: number;
}) {
  const text =
    remaining > 0
      ? `তোমার ${total}টির মধ্যে ${correct}টি সঠিক হয়েছে। বাকি ${remaining}টি আবার চেষ্টা করি।`
      : `দারুণ! তোমার ${total}টির মধ্যে সবগুলো সঠিক হয়েছে।`;

  return speakLearningVoice(text, {
    rate: 0.78,
    language: "bn-BD",
  });
}
