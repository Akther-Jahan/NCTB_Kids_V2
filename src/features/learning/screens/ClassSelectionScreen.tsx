import ProgressSyncNotice from "../components/ui/ProgressSyncNotice";
import React, { useCallback, useMemo } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { ScreenProps } from "../../../navigation/routes";
import { BottomNav } from "../../../components/BottomNav";
import { palette, radius, space, type, touch } from "../../../theme/theme";
import { feedback } from "../../../utils/feedback";
import { useStudentStore } from "../../student/store/studentStore";
import { speakLearningVoice, stopLearningVoice } from "../services/learningVoice";

import { useLessonSessionStore } from "../store/lessonSessionStore";
import { findResumeLesson } from "../utils/resumeLesson";

const bn = (n: number) => String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

const classes = [
  { id: 1, number: "১", title: "প্রথম শ্রেণি", icon: "🌱", bg: palette.successSoft, ink: palette.successDark },
  { id: 2, number: "২", title: "দ্বিতীয় শ্রেণি", icon: "🌻", bg: palette.warningSoft, ink: palette.ink },
  { id: 3, number: "৩", title: "তৃতীয় শ্রেণি", icon: "🌳", bg: palette.brandSoft, ink: palette.brandDark },
] as const;

export default function ClassSelectionScreen({ navigation }: ScreenProps<"ClassSelection">) {
  const profileClass = useStudentStore((state) => state.student?.classLevel);
  const studentId = useStudentStore((state) => state.student?.id);
  const sessions = useLessonSessionStore((state) => state.sessions);
  const resume = useMemo(() => findResumeLesson(sessions, studentId), [sessions, studentId]);
  const resumeStep = resume?.resume ? Math.min(resume.step + 1, resume.resume.totalSteps) : 0;
  useFocusEffect(useCallback(() => () => { void stopLearningVoice(); }, []));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.shell}>
          <Text accessibilityRole="header" style={styles.brand}>NCTB Kids</Text>
          <View style={styles.hero}>
            <Image source={require("../../../../assets/characters/mimi/waving.png")} style={styles.mimi} resizeMode="contain" />
            <View style={styles.copy}>
              <Text style={styles.title}>হ্যালো বন্ধু!</Text>
              <Text style={styles.prompt}>আজ কোন শ্রেণির বই পড়বে?</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="নির্দেশনা শুনি" style={styles.listen} onPress={() => {
              feedback.tap();
              void speakLearningVoice("হ্যালো বন্ধু! আজ কোন শ্রেণির বই পড়বে? একটি শ্রেণি বেছে নাও।", { language: "bn-BD" });
            }}><Text style={styles.emoji}>🔊</Text></Pressable>
          </View>
          <ProgressSyncNotice />
          {resume?.resume ? (
            <Pressable accessibilityRole="button"
              accessibilityLabel={`পাঠ চালিয়ে যাই, ${resume.resume.title}, ধাপ ${bn(resumeStep)}`}
              onPress={() => {
                feedback.tap();
                void stopLearningVoice();
                navigation.navigate("Lesson", { chapterId: resume.chapterId });
              }}
              style={({ pressed }) => [styles.resumeCard, pressed && styles.pressed]}>
              <Text style={styles.resumeIcon}>📖</Text>
              <View style={styles.copy}>
                <Text style={styles.resumeLabel}>যেখান থেকে থেমেছিলে</Text>
                <Text style={styles.resumeTitle}>{resume.resume.title}</Text>
                <Text style={styles.resumeLabel}>ধাপ {bn(resumeStep)} / {bn(resume.resume.totalSteps)}</Text>
                <Text style={styles.resumeAction}>আবার শুরু করি →</Text>
              </View>
            </Pressable>
          ) : null}
          {classes.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}${profileClass === item.id ? ", তোমার শ্রেণি" : ""}`} onPress={() => {
              feedback.tap();
              void stopLearningVoice();
              navigation.navigate("Subjects", { classId: item.id });
            }} style={({ pressed }) => [styles.card, { backgroundColor: item.bg }, pressed && styles.pressed]}>
              <View style={styles.numberBox}><Text style={[styles.number, { color: item.ink }]}>{item.number}</Text></View>
              <View style={styles.copy}>
                <Text style={[styles.classTitle, { color: item.ink }]}>{item.title}</Text>
                <Text style={[styles.subtitle, { color: item.ink }]}>{profileClass === item.id ? "তোমার শ্রেণি" : `Class ${item.id}`}</Text>
              </View>
              <Text style={styles.emoji}>{item.icon}</Text>
              <Text style={[styles.arrow, { color: item.ink }]}>›</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={styles.nav}><BottomNav navigation={navigation} active="ClassSelection" /></View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  resumeCard: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.brandDark, minHeight: touch.primary },
  resumeIcon: { fontSize: type.display },
  resumeLabel: { color: palette.onBrand, fontSize: type.small, fontWeight: "600" },
  resumeTitle: { color: palette.onBrand, fontSize: type.title, fontWeight: "900", marginVertical: space.xs },
  resumeAction: { color: palette.onBrand, fontSize: type.body, fontWeight: "900", marginTop: space.sm },
  safe: { flex: 1, backgroundColor: palette.bg },
  scroll: { flexGrow: 1, padding: space.lg },
  shell: { width: "100%", maxWidth: 620, alignSelf: "center", gap: space.md },
  brand: { fontSize: type.heading, fontWeight: "900", color: palette.brandDark },
  hero: { flexDirection: "row", alignItems: "center", backgroundColor: palette.card, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  mimi: { width: 76, height: 90 },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: type.title, fontWeight: "900", color: palette.ink },
  prompt: { fontSize: type.body, color: palette.inkSoft, marginTop: space.xs },
  listen: { width: touch.min, height: touch.min, borderRadius: radius.pill, backgroundColor: palette.infoSoft, alignItems: "center", justifyContent: "center" },
  card: { minHeight: 104, flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg, borderRadius: radius.lg },
  numberBox: { width: 56, height: 64, backgroundColor: palette.card, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  number: { fontSize: type.display, fontWeight: "900" },
  classTitle: { fontSize: type.title, fontWeight: "900" },
  subtitle: { fontSize: type.body, marginTop: space.xs },
  emoji: { fontSize: type.title },
  arrow: { fontSize: type.heading, fontWeight: "900" },
  pressed: { opacity: 0.85 },
  nav: { paddingHorizontal: space.lg, paddingBottom: space.sm, width: "100%", maxWidth: 652, alignSelf: "center" },
});
