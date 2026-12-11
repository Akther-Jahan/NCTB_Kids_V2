export const achievements = [
  { id: 'first_chapter', icon: '🌱', title: 'প্রথম পদক্ষেপ', description: '১টি পাঠ শেষ করো' },
  { id: 'five_chapters', icon: '📚', title: 'শেখার বন্ধু', description: '৫টি পাঠ শেষ করো' },
  { id: 'ten_chapters', icon: '🏅', title: 'জ্ঞান অভিযাত্রী', description: '১০টি পাঠ শেষ করো' },
  { id: 'star_collector_100', icon: '⭐', title: 'তারা সংগ্রাহক', description: '১০০টি তারা অর্জন করো' },
  { id: 'perfect_chapter', icon: '🎯', title: 'দারুণ দক্ষতা', description: 'একটি পাঠে ১০০% দক্ষতা অর্জন করো' },
  { id: 'identity_expert', icon: '🌻', title: 'আমার পরিচয়', description: 'আমার পরিচয় পাঠের পুরস্কার' },
] as const;

type History = Record<string, { completedAt: string; quizScore: number }>;

// Calendar dates in Bangladesh, independent of the device's timezone.
const dayIndex = (value: string | number) => Math.floor((new Date(value).getTime() + 6 * 3600000) / 86400000);

export function getCompletionStreak(history: History, now = Date.now()): number {
  const today = dayIndex(now);
  const days = new Set(Object.values(history).map(item => dayIndex(item.completedAt)).filter(day => Number.isFinite(day) && day <= today));
  let day = days.has(today) ? today : today - 1;
  let count = 0;
  while (days.has(day)) { count++; day--; }
  return count;
}

export function getAchievementIds(history: History, stars: number, existing: string[]): string[] {
  const ids = new Set(existing);
  const chapters = Object.values(history);
  if (chapters.length >= 1) ids.add('first_chapter');
  if (chapters.length >= 5) ids.add('five_chapters');
  if (chapters.length >= 10) ids.add('ten_chapters');
  if (stars >= 100) ids.add('star_collector_100');
  if (chapters.some(chapter => chapter.quizScore === 100)) ids.add('perfect_chapter');
  return Array.from(ids);
}
