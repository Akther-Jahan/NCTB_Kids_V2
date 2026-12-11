import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { palette, radius, space } from "../../../theme/theme";
import { feedback } from "../../../utils/feedback";
import { speakLearningVoice, stopLearningVoice } from "../services/learningVoice";
import type { ActivityAttemptResult } from "../types/attemptPolicy";
import { getNumberOrdering, isCorrectOrdering, shuffleOrdering } from "../utils/numberOrdering";
import MimiCharacter from "./MimiCharacter";
import { ActivityButton, ActivityHeader, ActivityHint } from "./ui";

type Props = {
  ordering: NonNullable<ReturnType<typeof getNumberOrdering>>;
  prompt: string;
  locale?: string;
  completed: boolean;
  attempts: number;
  maxAttempts: number;
  onAttempt: (correct: boolean) => ActivityAttemptResult;
};

export default function NumberOrderingActivity({ ordering, prompt, locale, completed, attempts, maxAttempts, onAttempt }: Props) {
  const { width } = useWindowDimensions();
  const [bank] = useState(() => shuffleOrdering(ordering.numbers, ordering.expected));
  const [order, setOrder] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);
  const locked = useRef(false);
  const display = (n: number) => locale?.startsWith("en") ? String(n) : String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)]);
  const say = (text: string) => void speakLearningVoice(text, { language: locale });
  useEffect(() => {
    const timer = setTimeout(() => void speakLearningVoice(prompt, { language: locale }), 300);
    return () => { clearTimeout(timer); void stopLearningVoice(); };
  }, [prompt, locale]);
  const shown = completed ? ordering.expected : order;
  const remaining = bank.filter(n => !shown.includes(n));
  const message = completed ? "দারুণ! তুমি সঠিকভাবে সাজিয়েছো।" : wrong ? "আবার চেষ্টা করো।" : "একটি করে সংখ্যায় চাপ দাও। ভুল হলে বসানো সংখ্যায় চাপ দিয়ে সরাও।";
  function submit() {
    if (completed || locked.current || order.length !== bank.length) return;
    locked.current = true;
    try {
      const correct = isCorrectOrdering(order, ordering.expected);
      onAttempt(correct);
      setWrong(!correct);
      if (!correct) feedback.warning();
      say(correct ? "দারুণ! সঠিক হয়েছে।" : "আবার চেষ্টা করো।");
    } finally { locked.current = false; }
  }
  return <View style={styles.container}>
    <ActivityHeader icon="🎮" title="সাজানোর খেলা" attempts={attempts} maxAttempts={maxAttempts} />
    <View style={styles.stage}>
      <MimiCharacter size={width >= 600 ? 112 : width < 360 ? 84 : 92} emotion={completed ? "celebrate" : "happy"} />
      <View style={styles.promptCard}><Text style={styles.label}>মিমির কাজ</Text><Text style={styles.prompt}>{prompt}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="নির্দেশনা শুনি" style={styles.listen} onPress={() => say(prompt)}><Text style={styles.label}>🔊 শুনি</Text></Pressable>
      </View>
    </View>
    <Text style={styles.heading}>সংখ্যাগুলো এখানে বসাও</Text>
    <View style={styles.tiles}>
      {bank.map((_,i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`ঘর ${display(i+1)}: ${shown[i] === undefined ? "খালি" : display(shown[i])}`} disabled={completed || shown[i] === undefined} onPress={() => { setOrder(old => old.filter((_,j) => j !== i)); setWrong(false); }} style={[styles.slot, shown[i] !== undefined && styles.filled]}><Text style={styles.number}>{shown[i] === undefined ? "?" : display(shown[i])}</Text></Pressable>)}
    </View>
    <View style={styles.ends}><Text style={styles.label}>{ordering.descending ? "সবচেয়ে বড়" : "সবচেয়ে ছোট"}</Text><Text style={styles.label}>{ordering.descending ? "সবচেয়ে ছোট" : "সবচেয়ে বড়"}</Text></View>
    {!completed && <><Text style={styles.heading}>একটি করে সংখ্যায় চাপ দাও</Text><View style={styles.tiles}>
      {remaining.map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={display(n)} style={styles.tile} onPress={() => { feedback.tap(); setOrder(old => old.includes(n) ? old : [...old,n]); setWrong(false); }}><Text style={styles.number}>{display(n)}</Text></Pressable>)}
    </View><ActivityButton title="মিলিয়ে দেখি ✓" disabled={order.length !== bank.length} onPress={submit} style={{width:"100%"}} />
    <ActivityButton title="আবার সাজাই" variant="secondary" disabled={!order.length} onPress={() => { setOrder([]); setWrong(false); }} style={{width:"100%"}} /></>}
    <ActivityHint message={message} variant={completed ? "success" : wrong ? "retry" : "hint"} onListen={() => say(message)} />
  </View>;
}
const styles = StyleSheet.create({
  container: { width:"100%", gap:space.md },
  stage: { flexDirection:"row", alignItems:"center", backgroundColor:palette.brandSoft, borderRadius:radius.lg, padding:space.sm, gap:space.sm },
  promptCard: { flex:1, backgroundColor:palette.card, borderRadius:radius.md, padding:space.md },
  label:{fontSize:14,color:palette.inkSoft,fontWeight:"700"},
  prompt:{fontSize:20,color:palette.ink,fontWeight:"900",lineHeight:28},
  listen:{minHeight:48,alignSelf:"flex-start",justifyContent:"center",paddingHorizontal:12,backgroundColor:palette.infoSoft,borderRadius:radius.pill,marginTop:4},
  heading:{fontSize:17,fontWeight:"900",color:palette.ink},
  tiles:{flexDirection:"row",flexWrap:"wrap",gap:6},
  slot:{flexGrow:1,minWidth:48,minHeight:56,paddingHorizontal:6,borderWidth:2,borderColor:palette.line,borderRadius:radius.sm,alignItems:"center",justifyContent:"center",backgroundColor:palette.bg},
  filled:{backgroundColor:palette.brandSoft,borderColor:palette.brand},
  tile:{flexGrow:1,minWidth:72,minHeight:68,borderRadius:radius.md,backgroundColor:palette.warningSoft,alignItems:"center",justifyContent:"center"},
  number:{fontSize:30,fontWeight:"900",color:palette.brandDark},
  ends:{flexDirection:"row",justifyContent:"space-between",gap:8},
});
