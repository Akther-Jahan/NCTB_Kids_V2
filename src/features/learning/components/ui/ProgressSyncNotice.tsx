import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, AppState } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { isSupabaseConfigured } from "../../../../config/supabase";
import { useStudentStore } from "../../../student/store/studentStore";
import { progressQueue } from "../../storage/progressQueue";
import { flushPendingProgress } from "../../services/syncService";
import { palette } from "../../../../theme/theme";

export default function ProgressSyncNotice({ showSynced = false, compact = false }: { showSynced?: boolean; compact?: boolean }) {
  const studentId = useStudentStore(s => s.student?.id);
  const eligible = Boolean(studentId && isSupabaseConfigured && !studentId.startsWith("local-"));
  const [snapshot, setSnapshot] = useState<{ id: string; count: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    if (!eligible || !studentId) return;
    const token = ++generation.current;
    let count: number | null = null;
    try { count = (await progressQueue.list(studentId)).length; } catch { /* unknown, not synced */ }
    if (generation.current === token) setSnapshot({ id: studentId, count });
  }, [eligible, studentId]);
  useFocusEffect(useCallback(() => {
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 5000);
    const sub = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => { generation.current++; clearInterval(timer); sub.remove(); };
  }, [refresh]));
  const retry = async () => {
    if (!studentId || busy) return;
    setBusy(true);
    try { await flushPendingProgress(studentId); } finally { setBusy(false); void refresh(); }
  };
  if (!eligible || !snapshot || snapshot.id !== studentId) return null;
  const count = snapshot.count;
  if (count === 0 && !showSynced) return null;
  const bn = (n: number) => String(n).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)]);
  return <View style={[styles.card, compact && { padding: 9, marginTop: 10 }, count === 0 && styles.success]} accessibilityLiveRegion="polite">
    <Text style={styles.title}>{count === null ? "ফলাফল পাঠানোর অবস্থা জানা যায়নি" : count === 0 ? "সংরক্ষিত ফলাফল পাঠানো হয়েছে" : `${bn(count)}টি ফলাফল অনলাইনে পাঠানোর জন্য রাখা আছে`}</Text>
    {count !== 0 ? <>{!compact ? <Text style={styles.copy}>ইন্টারনেট পেলে আবার পাঠানোর চেষ্টা হবে। শেখা চালিয়ে যাও।</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void retry(); }} style={styles.button}>
        {busy ? <ActivityIndicator color={palette.brandDark} /> : <Text style={styles.title}>আবার পাঠাই</Text>}
      </Pressable></> : null}
  </View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: palette.warningSoft, padding: 12, borderRadius: 16, gap: 6, width: "100%" },
  success: { backgroundColor: palette.successSoft },
  title: { color: palette.ink, fontSize: 15, fontWeight: "700" },
  copy: { color: palette.inkSoft, fontSize: 14 },
  button: { minHeight: 48, justifyContent: "center", alignItems: "center", backgroundColor: palette.card, borderRadius: 12 },
});
