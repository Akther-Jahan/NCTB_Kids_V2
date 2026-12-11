import AsyncStorage from "@react-native-async-storage/async-storage";
import { env } from "../../../config/env";

const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_CHARS = 500_000;
const keyFor = (id: string) =>
  `nctb:published-curriculum:v1:${encodeURIComponent(env.SUPABASE_URL)}:${id}`;

export type CachedContent<T> = { data: T; fromCache: boolean };

// Do not hide permission, schema, configuration or publication errors.
export function isNetworkFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /failed to fetch|fetch failed|network request failed|networkerror|network error|load failed: typeerror: failed to fetch|econnreset|econnrefused|enotfound|etimedout|socket hang up|connection timed out/i.test(message);
}

export async function loadPublishedContent<T>(
  id: string,
  fetchContent: () => Promise<T>,
  valid: (value: unknown) => value is T,
): Promise<CachedContent<T>> {
  const key = keyFor(id);
  let data: T;
  try {
    data = await fetchContent();
  } catch (error) {
    if (!isNetworkFailure(error)) throw error;
    let raw: string | null = null;
    try { raw = await AsyncStorage.getItem(key); } catch { /* storage unavailable */ }
    if (raw) {
      try {
        const entry = JSON.parse(raw);
        const age = Date.now() - entry.savedAt;
        if (Number.isFinite(age) && age >= 0 && age <= MAX_AGE && valid(entry.data)) {
          return { data: entry.data, fromCache: true };
        }
      } catch { /* invalid cache */ }
      try { await AsyncStorage.removeItem(key); } catch { /* best effort */ }
    }
    throw new Error("ইন্টারনেট সংযোগ নেই। এই পাঠের সংরক্ষিত তথ্য পাওয়া যায়নি। ইন্টারনেট চালু করে আবার চেষ্টা করো।");
  }
  // A successful empty/null response is authoritative; never resurrect old content.
  try {
    if (valid(data)) {
      const raw = JSON.stringify({ savedAt: Date.now(), data });
      if (raw.length <= MAX_CHARS) await AsyncStorage.setItem(key, raw);
      else await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.removeItem(key);
    }
  } catch { /* online content remains usable if storage fails */ }
  return { data, fromCache: false };
}
