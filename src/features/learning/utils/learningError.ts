import { isNetworkFailure } from "../services/curriculumCache";

export function learningErrorMessage(error: unknown, fallback: string): string {
  if (isNetworkFailure(error)) return "ইন্টারনেট সংযোগে সমস্যা হচ্ছে। সংযোগ দেখে আবার চেষ্টা করো।";
  if (error instanceof Error && error.message.startsWith("ইন্টারনেট সংযোগ নেই।")) return error.message;
  if (__DEV__) console.warn("Curriculum load failed", error);
  return fallback;
}
