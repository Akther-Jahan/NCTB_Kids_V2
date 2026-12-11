import type { ParentChild } from "../services/parentService";
import { bengaliNumber as bn } from "../../../utils/bengaliNumber";

export function summarizeLearning(child: ParentChild) {
  const subjects = child.subjectProgress.filter(s => Number.isFinite(s.totalChapters) && Number.isFinite(s.completedChapters) && s.totalChapters >= 0 && s.completedChapters >= 0 && s.completedChapters <= s.totalChapters);
  const total = subjects.reduce((n, s) => n + s.totalChapters, 0);
  const completed = subjects.reduce((n, s) => n + s.completedChapters, 0);
  const available = subjects.length > 0 && subjects.length === child.subjectProgress.length && total > 0;
  return { available, total, completed, remaining: total - completed, percentage: available ? Math.round(100 * completed / total) : null, subjects };
}

export function learningReportText(child: ParentChild, fetchedAt: number) {
  const report = summarizeLearning(child);
  return ["NCTB Kids — শেখার রিপোর্ট", `শিক্ষার্থী: ${child.displayName}`, `নিবন্ধিত শ্রেণি: ${bn(child.classLevel)}`, `রিপোর্ট সংগ্রহ: ${new Date(fetchedAt).toLocaleString('bn-BD')}`, report.available ? `সম্পন্ন পাঠ: ${bn(report.completed)}/${bn(report.total)} | বাকি: ${bn(report.remaining)} | পাঠ শেষের হার: ${bn(report.percentage ?? 0)}%` : 'পাঠের পূর্ণাঙ্গ তথ্য পাওয়া যায়নি।', `মোট তারা: ${bn(child.totalStars)} | পয়েন্ট: ${bn(child.totalPoints)}`, ...report.subjects.map(s => `${s.titleBn || s.titleEn || s.subjectId}: ${bn(s.completedChapters)}/${bn(s.totalChapters)} পাঠ শেষ`), 'পাঠ শেষের হার পরীক্ষার নম্বর বা উত্তর দেওয়ার দক্ষতা নয়।', 'ভুল উত্তর ও পুনরায় অনুশীলনের বিস্তারিত তথ্য এই রিপোর্টে নেই।'].join('\n');
}
