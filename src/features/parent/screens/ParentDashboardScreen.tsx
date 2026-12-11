import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import DashboardSafeArea from "../../../components/ui/DashboardSafeArea";
import DashboardRing from "../../../components/ui/DashboardRing";
import { bengaliNumber } from "../../../utils/bengaliNumber";

import { env } from "../../../config/env";
import { useAuth } from "../../../contexts/AuthContext";
import type { ScreenProps } from "../../../navigation/routes";
import {
  parentService,
  type ParentChild,
  type ParentLinkRequest,
} from "../services/parentService";

import { summarizeLearning, learningReportText } from "../utils/learningReport";

const statusText: Record<
  ParentLinkRequest["status"],
  string
> = {
  pending: "শিক্ষার্থীর অনুমোদনের অপেক্ষায়",
  approved: "অনুমোদিত",
  rejected: "প্রত্যাখ্যাত",
  cancelled: "বাতিল",
  expired: "মেয়াদ শেষ",
};

function getStatusText(
  status: ParentLinkRequest["status"],
) {
  return statusText[status] ?? status;
}

function subjectColor(subjectId: string) {
  const normalized = subjectId.toLowerCase();

  if (normalized.includes("bangla")) {
    return "#63B95B";
  }

  if (normalized.includes("english")) {
    return "#61A9E6";
  }

  if (normalized.includes("math")) {
    return "#F5A94A";
  }

  return "#9B7BE3";
}

function avatarEmoji(avatarKey: string) {
  const normalized = avatarKey.toLowerCase();

  if (normalized.includes("mimi")) {
    return "👧";
  }

  if (normalized.includes("cat")) {
    return "🐱";
  }

  if (normalized.includes("bear")) {
    return "🐻";
  }

  return "🐯";
}

export default function ParentDashboardScreen({
  navigation,
}: ScreenProps<"ParentDashboard">) {
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isTablet = width >= 700;

  const maxWidth = isTablet ? 980 : 720;
  const horizontalPadding = isSmallPhone
    ? 12
    : isTablet
      ? 28
      : 16;

  const {
    user,
    isAuthenticated,
    loading: authLoading,
    logout,
  } = useAuth();

  const [children, setChildren] = useState<
    ParentChild[]
  >([]);
  const [requests, setRequests] = useState<
    ParentLinkRequest[]
  >([]);
  const [selectedId, setSelectedId] =
    useState("");
  const [childName, setChildName] =
    useState("");
  const [studentCode, setStudentCode] =
    useState("");
  const [loadingData, setLoadingData] =
    useState(true);
  const [sending, setSending] =
    useState(false);
  const [loggingOut, setLoggingOut] =
    useState(false);
  const [error, setError] = useState("");

  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const loadDashboard = useCallback(async () => {
    setError("");
    setLoadingData(true);

    try {
      const [nextChildren, nextRequests] =
        await Promise.all([
          parentService.getChildren(),
          parentService.getLinkRequests(),
        ]);

      setChildren(nextChildren);
      setRequests(nextRequests);
      setFetchedAt(Date.now());

      setSelectedId((current) =>
        nextChildren.some(
          (child) => child.id === current,
        )
          ? current
          : (nextChildren[0]?.id ?? ""),
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Dashboard data load হয়নি।",
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!isAuthenticated) {
      navigation.replace("Login");
      return;
    }

    let active = true;
    let removeRealtime:
      | (() => void)
      | undefined;

    void loadDashboard();

    void parentService
      .subscribeToLinkChanges(() => {
        void loadDashboard();
      })
      .then((remove) => {
        if (active) {
          removeRealtime = remove;
        } else {
          remove();
        }
      })
      .catch((subscriptionError) => {
        console.warn(
          "Parent link realtime subscription failed.",
          subscriptionError,
        );
      });

    return () => {
      active = false;
      removeRealtime?.();
    };
  }, [
    authLoading,
    isAuthenticated,
    loadDashboard,
    navigation,
  ]);

  const selectedChild = useMemo(
    () =>
      children.find(
        (child) => child.id === selectedId,
      ) ?? children[0],
    [children, selectedId],
  );

  const report = selectedChild ? summarizeLearning(selectedChild) : null;
  const shareReport = async () => {
    if (!selectedChild || fetchedAt === null || loadingData || error) return;
    try {
      await Share.share({ message: learningReportText(selectedChild, fetchedAt) });
    } catch {
      Alert.alert("রিপোর্ট শেয়ার করা যায়নি", "আবার চেষ্টা করুন।");
    }
  };

  const pendingRequests = useMemo(
    () =>
      requests.filter(
        (request) =>
          request.status === "pending",
      ),
    [requests],
  );

  const totalStars = useMemo(
    () =>
      children.reduce(
        (total, child) =>
          total + child.totalStars,
        0,
      ),
    [children],
  );

  const averageProgress = useMemo(() => {
    if (children.length === 0) {
      return 0;
    }

    return Math.round(
      children.reduce(
        (total, child) =>
          total + child.totalProgress,
        0,
      ) / children.length,
    );
  }, [children]);

  const sendLinkRequest = async () => {
    const normalizedName = childName
      .trim()
      .replace(/\s+/g, " ");
    const normalizedCode = studentCode
      .trim()
      .toUpperCase();

    if (!normalizedName) {
      Alert.alert(
        "শিশুর নাম দিন",
        "Parent হিসেবে আপনার সন্তানের নাম লিখুন।",
      );
      return;
    }

    if (normalizedName.length > 40) {
      Alert.alert(
        "নামটি অনেক বড়",
        "শিশুর নাম সর্বোচ্চ ৪০ অক্ষরের হতে পারবে।",
      );
      return;
    }

    if (!normalizedCode) {
      Alert.alert(
        "শিক্ষার্থী আইডি দিন",
        "Child-এর Subjects screen থেকে শিক্ষার্থী আইডি দেখুন।",
      );
      return;
    }

    setSending(true);

    try {
      await parentService.requestLink(
        normalizedCode,
        normalizedName,
      );

      setChildName("");
      setStudentCode("");
      await loadDashboard();

      Alert.alert(
        "Request পাঠানো হয়েছে",
        "এখন child-এর Subjects screen খুলুন। সেখানে Allow Parent চাপলে account link হবে।",
      );
    } catch (requestError) {
      Alert.alert(
        "Request পাঠানো যায়নি",
        requestError instanceof Error
          ? requestError.message
          : "আবার চেষ্টা করুন।",
      );
    } finally {
      setSending(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);

    try {
      await logout();

      navigation.reset({
        index: 0,
        routes: [{ name: "Subjects" }],
      });
    } catch (logoutError) {
      Alert.alert(
        "Logout হয়নি",
        logoutError instanceof Error
          ? logoutError.message
          : "আবার চেষ্টা করুন।",
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(
      "অভিভাবকের অ্যাকাউন্ট থেকে বের হোন?",
      "Logout করলে আবার অভিভাবকের ড্যাশবোর্ড দেখতে login করতে হবে।",
      [
        {
          text: "না",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: () =>
            void handleLogout(),
        },
      ],
    );
  };

  const openAccountDeletion = () => {
    if (!env.ACCOUNT_DELETION_URL) {
      Alert.alert(
        "Account deletion",
        "Account-deletion request URL এখনো configure করা হয়নি।",
      );
      return;
    }

    void Linking.openURL(
      env.ACCOUNT_DELETION_URL,
    ).catch(() =>
      Alert.alert(
        "লিংক খোলা যায়নি",
        "আবার চেষ্টা করুন।",
      ),
    );
  };

  if (
    authLoading ||
    (!isAuthenticated && loadingData)
  ) {
    return (
      <DashboardSafeArea>
        <View style={styles.centerState}>
          <ActivityIndicator
            size="large"
            color="#7553BA"
          />
          <Text style={styles.centerTitle}>
            অভিভাবকের ড্যাশবোর্ড খুলছে…
          </Text>
        </View>
      </DashboardSafeArea>
    );
  }

  return (
    <DashboardSafeArea>
      <View style={styles.page}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loadingData}
              onRefresh={() =>
                void loadDashboard()
              }
              colors={["#7553BA"]}
              tintColor="#7553BA"
            />
          }
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal:
                horizontalPadding,
            },
          ]}
        >
          <View
            style={[
              styles.shell,
              { maxWidth },
            ]}
          >
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.headerEyebrow}>
                  অভিভাবকের অংশ
                </Text>
                <Text
                  style={[
                    styles.headerTitle,
                    isTablet &&
                      styles.headerTitleTablet,
                  ]}
                >
                  অভিভাবকের ড্যাশবোর্ড
                </Text>
                <Text style={styles.parentName}>
                  {user?.name ??
                    user?.email ??
                    "Parent"}
                </Text>
              </View>

              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="রিপোর্ট আবার সংগ্রহ করুন"
                  disabled={loadingData}
                  onPress={() =>
                    void loadDashboard()
                  }
                  style={({ pressed }) => [
                    styles.headerIconButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={styles.headerIconText}
                  >
                    {loadingData ? "…" : "↻"}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Student app-এ ফিরে যাই"
                  onPress={() =>
                    navigation.navigate(
                      "Subjects",
                    )
                  }
                  style={({ pressed }) => [
                    styles.closeButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.closeIcon}>
                    ×
                  </Text>
                </Pressable>
              </View>
            </View>

            {error ? (
              <View style={styles.errorCard}>
                <View
                  style={styles.errorIconCircle}
                >
                  <Text style={styles.errorIcon}>
                    !
                  </Text>
                </View>

                <View style={styles.errorCopy}>
                  <Text style={styles.errorTitle}>
                    রিপোর্ট পাওয়া যায়নি
                  </Text>
                  <Text
                    style={styles.errorText}
                    numberOfLines={3}
                  >
                    {error}
                  </Text>
                </View>

                <Pressable
                  onPress={() =>
                    void loadDashboard()
                  }
                  style={styles.retryButton}
                >
                  <Text style={styles.retryText}>
                    আবার
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.hero}>
              <View style={styles.heroOrbOne} />
              <View style={styles.heroOrbTwo} />

              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>
                  পরিবারের শেখা
                </Text>
                <Text
                  style={[
                    styles.heroTitle,
                    isSmallPhone &&
                      styles.heroTitleSmall,
                    isTablet &&
                      styles.heroTitleTablet,
                  ]}
                >
                  সন্তানের শেখা
                  {"\n"}এক নজরে দেখুন
                </Text>
                <Text style={styles.heroText}>
                  অগ্রগতি, তারা ও বিষয়ভিত্তিক তথ্য দেখুন।
                </Text>
              </View>

              <View style={styles.heroIconCircle}>
                <Text style={styles.heroIcon}>
                  👪
                </Text>
              </View>

              <View style={styles.cloudBadge}>
                <Text style={styles.cloudBadgeIcon}>
                  ☁️
                </Text>
                <Text style={styles.cloudBadgeText}>
                  অনলাইন রিপোর্ট
                </Text>
              </View>
            </View>

            <View style={styles.metricRow}>
              <MetricCard
                icon="👧"
                value={children.length}
                label="সংযুক্ত শিক্ষার্থী"
                backgroundColor="#EEE6FF"
              />
              <MetricCard
                icon="⭐"
                value={totalStars}
                label="মোট তারা"
                backgroundColor="#FFF1C8"
              />
              <MetricCard
                icon="📈"
                value={`${averageProgress}%`}
                label="গড় অগ্রগতি"
                backgroundColor="#E1F5DD"
              />
            </View>

            <View style={styles.linkCard}>
              <View style={styles.cardHeader}>
                <View style={styles.linkIconCircle}>
                  <Text style={styles.linkIcon}>
                    🔗
                  </Text>
                </View>

                <View style={styles.cardHeaderCopy}>
                  <Text style={styles.cardEyebrow}>
                    শিক্ষার্থী সংযোগ
                  </Text>
                  <Text style={styles.cardTitle}>
                    সন্তানকে যুক্ত করুন
                  </Text>
                </View>
              </View>

              <Text style={styles.helperText}>
                শিশুর নাম ও বইয়ের পর্দায় থাকা শিক্ষার্থী আইডি লিখে সংযোগের অনুরোধ পাঠান।
              </Text>

              <View style={styles.nameInputWrap}>
                <Text style={styles.codeIcon}>
                  😊
                </Text>

                <TextInput
                  value={childName}
                  editable={!sending}
                  onChangeText={setChildName}
                  maxLength={40}
                  autoCapitalize="words"
                  autoCorrect={false}
                  placeholder="শিশুর নাম, যেমন: রাফি"
                  placeholderTextColor="#AAA1AE"
                  selectionColor="#7553BA"
                  returnKeyType="next"
                  style={styles.codeInput}
                  accessibilityLabel="শিশুর নাম"
                />
              </View>

              <View style={styles.codeRow}>
                <View style={styles.codeInputWrap}>
                  <Text style={styles.codeIcon}>
                    🪪
                  </Text>

                  <TextInput
                    value={studentCode}
                    editable={!sending}
                    onChangeText={setStudentCode}
                    onSubmitEditing={() =>
                      void sendLinkRequest()
                    }
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="যেমন: SS-C1-ABC123"
                    placeholderTextColor="#AAA1AE"
                    selectionColor="#7553BA"
                    returnKeyType="send"
                    style={styles.codeInput}
                    accessibilityLabel="শিক্ষার্থী আইডি"
                  />
                </View>

                <Pressable
                  accessibilityRole="button"
                  disabled={
                    sending ||
                    !childName.trim() ||
                    !studentCode.trim()
                  }
                  onPress={() =>
                    void sendLinkRequest()
                  }
                  style={({ pressed }) => [
                    styles.sendButton,
                    (sending ||
                      !childName.trim() ||
                      !studentCode.trim()) &&
                      styles.sendButtonDisabled,
                    pressed &&
                      !sending &&
                      childName.trim() &&
                      studentCode.trim() &&
                      styles.sendButtonPressed,
                  ]}
                >
                  <Text style={styles.sendIcon}>
                    {sending ? "…" : "→"}
                  </Text>
                </Pressable>
              </View>

              {pendingRequests.length > 0 ? (
                <View style={styles.requestList}>
                  {pendingRequests.map(
                    (request) => (
                      <View
                        key={request.id}
                        style={styles.requestRow}
                      >
                        <View
                          style={
                            styles.requestIconCircle
                          }
                        >
                          <Text
                            style={
                              styles.requestIcon
                            }
                          >
                            ⏳
                          </Text>
                        </View>

                        <View
                          style={
                            styles.requestCopy
                          }
                        >
                          <Text
                            style={
                              styles.requestTitle
                            }
                          >
                            {getStatusText(
                              request.status,
                            )}
                          </Text>
                          <Text
                            style={
                              styles.requestName
                            }
                            numberOfLines={1}
                          >
                            {request.requestedName}
                          </Text>
                          <Text
                            style={
                              styles.requestId
                            }
                          >
                            অনুরোধ #
                            {request.id.slice(0, 8)}
                          </Text>
                        </View>

                        <View
                          style={
                            styles.pendingBadge
                          }
                        >
                          <Text
                            style={
                              styles.pendingText
                            }
                          >
                            অপেক্ষমাণ
                          </Text>
                        </View>
                      </View>
                    ),
                  )}
                </View>
              ) : null}
            </View>

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionEyebrow}>
                  শিক্ষার্থীর পরিচিতি
                </Text>
                <Text style={styles.sectionTitle}>
                  আমার সন্তান
                </Text>
              </View>

              <Text style={styles.childCount}>
                {bengaliNumber(children.length)} জন যুক্ত
              </Text>
            </View>

            {children.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                contentContainerStyle={
                  styles.childrenRow
                }
              >
                {children.map((child) => {
                  const active =
                    child.id ===
                    selectedChild?.id;

                  return (
                    <Pressable
                      key={child.id}
                      onPress={() =>
                        setSelectedId(child.id)
                      }
                      style={({ pressed }) => [
                        styles.childCard,
                        active &&
                          styles.childCardActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.childAvatar,
                          active &&
                            styles.childAvatarActive,
                        ]}
                      >
                        <Text
                          style={
                            styles.childAvatarEmoji
                          }
                        >
                          {avatarEmoji(
                            child.avatarKey,
                          )}
                        </Text>
                      </View>

                      <Text
                        style={[
                          styles.childName,
                          active &&
                            styles.childNameActive,
                        ]}
                        numberOfLines={1}
                      >
                        {child.displayName}
                      </Text>

                      <Text
                        style={[
                          styles.childClass,
                          active &&
                            styles.childClassActive,
                        ]}
                      >
                        শ্রেণি {bengaliNumber(child.classLevel)}
                      </Text>

                      {active ? (
                        <View
                          style={
                            styles.selectedDot
                          }
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Text style={styles.emptyIcon}>
                    ＋
                  </Text>
                </View>
                <Text style={styles.emptyTitle}>
                  এখনো কোনো শিক্ষার্থী যুক্ত হয়নি
                </Text>
                <Text style={styles.emptyText}>
                  উপরে শিশুর নাম ও শিক্ষার্থী আইডি দিয়ে অনুরোধ পাঠান। তারপর শিশুর ডিভাইস থেকে অনুমোদন দিন।
                </Text>
              </View>
            )}

            {selectedChild ? (
              <>
                <View style={styles.progressCard}>
                  <View style={styles.progressHeader}>
                    <View>
                      <Text
                        style={
                          styles.progressEyebrow
                        }
                      >
                        নির্বাচিত শিক্ষার্থী
                      </Text>
                      <Text
                        style={styles.progressTitle}
                      >
                        শেখার অগ্রগতি
                      </Text>
                    </View>

                    <View
                      style={styles.classBadge}
                    >
                      <Text
                        style={
                          styles.classBadgeText
                        }
                      >
                        শ্রেণি {bengaliNumber(selectedChild.classLevel)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.overallRow}>
                    <ProgressRing
                      value={
                        selectedChild.totalProgress
                      }
                    />

                    <View style={styles.overallCopy}>
                      <Text
                        style={styles.selectedName}
                        numberOfLines={1}
                      >
                        {selectedChild.displayName}
                      </Text>

                      <View
                        style={
                          styles.studentIdChip
                        }
                      >
                        <Text
                          style={
                            styles.studentIdIcon
                          }
                        >
                          🪪
                        </Text>
                        <Text
                          style={
                            styles.studentIdText
                          }
                          numberOfLines={1}
                        >
                          {
                            selectedChild.studentCode
                          }
                        </Text>
                      </View>

                      <View
                        style={styles.scoreRow}
                      >
                        <ScorePill
                          icon="⭐"
                          value={
                            selectedChild.totalStars
                          }
                          label="তারা"
                        />
                        <ScorePill
                          icon="🏆"
                          value={
                            selectedChild.totalPoints
                          }
                          label="পয়েন্ট"
                        />
                      </View>
                    </View>
                  </View>

                  <View style={styles.reportSummary}>
                    <Text style={styles.reportTitle}>পাঠ সম্পন্ন করার সারসংক্ষেপ</Text>
                    {report?.available ? <>
                      <View style={styles.reportRow}>
                        <MetricCard icon="✓" value={report.completed} label="সম্পন্ন পাঠ" backgroundColor="#DFF5DB" />
                        <MetricCard icon="📚" value={report.remaining} label="বাকি পাঠ" backgroundColor="#FFFFFF" />
                      </View>
                      <Text style={styles.reportNote}>মোট {bengaliNumber(report.total)}টি পাঠের মধ্যে {bengaliNumber(report.percentage ?? 0)}% শেষ।</Text>
                    </> : <Text style={styles.reportNote}>পাঠের পূর্ণাঙ্গ তথ্য পাওয়া যায়নি।</Text>}
                    <Text style={styles.reportNote}>এই রিপোর্ট নিবন্ধিত শ্রেণির পাঠের তথ্য দেখায়। পাঠ শেষের হার পরীক্ষার নম্বর নয়।</Text>
                    {fetchedAt !== null && <Text style={styles.reportNote}>সর্বশেষ রিপোর্ট সংগ্রহ: {new Date(fetchedAt).toLocaleString('bn-BD')}</Text>}
                    {!!error && <Text style={styles.reportNote}>নতুন তথ্য পাওয়া যায়নি। আগের রিপোর্ট দেখানো হচ্ছে।</Text>}
                    <Pressable accessibilityRole="button" disabled={loadingData || !!error || fetchedAt === null} onPress={() => void shareReport()} style={[styles.reportShare, (loadingData || !!error || fetchedAt === null) && {opacity: 0.5}]}>
                      <Text style={styles.reportShareText}>↗ শেখার রিপোর্ট শেয়ার করুন</Text>
                    </Pressable>
                  </View>
                  <Text
                    style={
                      styles.subjectSectionTitle
                    }
                  >
                    বিষয়ভিত্তিক অগ্রগতি
                  </Text>

                  {selectedChild.subjectProgress
                    .length > 0 ? (
                    <View
                      style={styles.progressList}
                    >
                      {selectedChild.subjectProgress.map(
                        (subject) => (
                          <ProgressBar
                            key={
                              subject.subjectId
                            }
                            label={
                              subject.titleBn ||
                              subject.titleEn ||
                              subject.subjectId
                            }
                            detail={`${bengaliNumber(subject.completedChapters)}/${bengaliNumber(subject.totalChapters)}টি পাঠ শেষ`}
                            value={
                              subject.percentage
                            }
                            color={subjectColor(
                              subject.subjectId,
                            )}
                          />
                        ),
                      )}
                    </View>
                  ) : (
                    <View
                      style={styles.noProgressCard}
                    >
                      <Text
                        style={styles.noProgressIcon}
                      >
                        📚
                      </Text>
                      <Text
                        style={styles.noProgressText}
                      >
                        প্রকাশিত পাঠ শেষ করলে এখানে বিষয়ভিত্তিক অগ্রগতি দেখা যাবে।
                      </Text>
                    </View>
                  )}
                  <View style={styles.reportSummary}>
                    <Text style={styles.reportTitle}>আরও অনুশীলনের তথ্য</Text>
                    <Text style={styles.reportNote}>বর্তমান অনলাইন রিপোর্টে ভুল উত্তর বা পুনরায় অনুশীলনের বিস্তারিত নেই। শুধু অসম্পন্ন পাঠের সংখ্যা থেকে দুর্বলতা নির্ধারণ করা যায় না।</Text>
                  </View>
                </View>

                <View style={styles.backupCard}>
                  <View
                    style={styles.backupIconCircle}
                  >
                    <Text style={styles.backupIcon}>
                      ☁️
                    </Text>
                  </View>

                  <View style={styles.backupCopy}>
                    <Text
                      style={styles.backupTitle}
                    >
                      সংযুক্ত শিক্ষার্থীর রিপোর্ট
                    </Text>
                    <Text
                      style={styles.backupText}
                    >
                      এখানে সার্ভারে সংরক্ষিত অগ্রগতি দেখা যায়। অফলাইনের নতুন ফলাফল পাঠানো না হওয়া পর্যন্ত এখানে নাও দেখা যেতে পারে।
                    </Text>
                  </View>

                  <View style={styles.activeBadge}>
                    <Text
                      style={styles.activeBadgeText}
                    >
                      সংযুক্ত
                    </Text>
                  </View>
                </View>
              </>
            ) : null}

            <View style={styles.accountCard}>
              <View style={styles.accountHeader}>
                <View
                  style={styles.accountIconCircle}
                >
                  <Text
                    style={styles.accountIcon}
                  >
                    ⚙️
                  </Text>
                </View>

                <View>
                  <Text
                    style={styles.accountEyebrow}
                  >
                    অ্যাকাউন্ট
                  </Text>
                  <Text
                    style={styles.accountTitle}
                  >
                    অভিভাবকের সেটিংস
                  </Text>
                </View>
              </View>

              <Pressable
                disabled={loggingOut}
                onPress={confirmLogout}
                style={({ pressed }) => [
                  styles.logoutButton,
                  loggingOut &&
                    styles.logoutButtonDisabled,
                  pressed &&
                    !loggingOut &&
                    styles.pressed,
                ]}
              >
                <Text style={styles.logoutIcon}>
                  ↪
                </Text>
                <Text style={styles.logoutText}>
                  {loggingOut
                    ? "বের হচ্ছেন…"
                    : "অভিভাবকের অ্যাকাউন্ট থেকে বের হোন"}
                </Text>
                <Text style={styles.rowArrow}>
                  ›
                </Text>
              </Pressable>

              <Pressable
                onPress={openAccountDeletion}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.deleteIcon}>
                  🗑️
                </Text>
                <Text style={styles.deleteText}>
                  অ্যাকাউন্ট ও তথ্য মুছে ফেলার অনুরোধ
                </Text>
                <Text style={styles.rowArrow}>
                  ›
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    </DashboardSafeArea>
  );
}

function MetricCard({
  icon,
  value,
  label,
  backgroundColor,
}: {
  icon: string;
  value: number | string;
  label: string;
  backgroundColor: string;
}) {
  return (
    <View
      style={[
        styles.metricCard,
        { backgroundColor },
      ]}
    >
      <Text style={styles.metricIcon}>{icon}</Text>
      <Text
        style={styles.metricValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {bengaliNumber(value)}
      </Text>
      <Text style={styles.metricLabel}>
        {label}
      </Text>
    </View>
  );
}

function ProgressRing({ value }: { value: number }) {
  return <DashboardRing value={value} size={105} />;
}

function ScorePill({
  icon,
  value,
  label,
}: {
  icon: string;
  value: number;
  label: string;
}) {
  return (
    <View style={styles.scorePill}>
      <Text style={styles.scoreIcon}>{icon}</Text>
      <View>
        <Text style={styles.scoreValue}>
          {bengaliNumber(value)}
        </Text>
        <Text style={styles.scoreLabel}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function ProgressBar({
  label,
  detail,
  value,
  color,
}: {
  label: string;
  detail: string;
  value: number;
  color: string;
}) {
  const safeValue = Math.max(
    0,
    Math.min(100, Math.round(value)),
  );

  const progressWidth =
    `${safeValue}%` as `${number}%`;

  return (
    <View style={styles.progressItem}>
      <View style={styles.progressTopRow}>
        <View style={styles.progressCopy}>
          <Text
            style={styles.progressLabel}
            numberOfLines={1}
          >
            {label}
          </Text>
          <Text style={styles.progressDetail}>
            {detail}
          </Text>
        </View>

        <Text style={styles.progressValue}>
          {bengaliNumber(safeValue)}%
        </Text>
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: progressWidth,
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F6F3F8",
  },

  page: {
    flex: 1,
    backgroundColor: "#F6F3F8",
  },

  scrollContent: {
    paddingTop: 7,
    paddingBottom: 34,
  },

  shell: {
    width: "100%",
    alignSelf: "center",
  },

  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  centerTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: "900",
    color: "#28232B",
  },

  header: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
  },

  headerCopy: {
    flex: 1,
    marginRight: 10,
  },

  headerEyebrow: {
    fontSize: 9,
    letterSpacing: 1.6,
    fontWeight: "900",
    color: "#978D9B",
  },

  headerTitle: {
    marginTop: 3,
    fontSize: 25,
    fontWeight: "900",
    color: "#1D191F",
  },

  headerTitleTablet: {
    fontSize: 32,
  },

  parentName: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: "700",
    color: "#786F7B",
  },

  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  headerIconButton: {
    width: 41,
    height: 41,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
  },

  headerIconText: {
    fontSize: 21,
    fontWeight: "900",
    color: "#7553BA",
  },

  closeButton: {
    width: 41,
    height: 41,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#1A171C",
  },

  closeIcon: {
    marginTop: -2,
    fontSize: 23,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  pressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.88,
  },

  errorCard: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 11,
    padding: 11,
    borderWidth: 1,
    borderColor: "#F0B2B2",
    borderRadius: 20,
    backgroundColor: "#FFE9E9",
  },

  errorIconCircle: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#D85C5C",
  },

  errorIcon: {
    fontSize: 18,
    fontWeight: "900",
    color: "#FFFFFF",
  },

  errorCopy: {
    flex: 1,
    marginHorizontal: 10,
  },

  errorTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#8E3737",
  },

  errorText: {
    marginTop: 3,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: "700",
    color: "#A45656",
  },

  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
  },

  retryText: {
    fontSize: 9,
    fontWeight: "900",
    color: "#A44545",
  },

  reportSummary: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: '#F1EBFF', gap: 8 },
  reportTitle: { fontWeight: '800', fontSize: 16, color: '#5B3D9C' },
  reportRow: { flexDirection: 'row', gap: 8 },
  reportNote: { color: '#51465E', fontSize: 13, lineHeight: 20 },
  reportShare: { minHeight: 48, borderRadius: 16, padding: 12, backgroundColor: '#7653BD', justifyContent: 'center', alignItems: 'center' },
  reportShareText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  hero: {
    position: "relative",
    overflow: "hidden",
    minHeight: 164,
    padding: 18,
    borderRadius: 30,
    backgroundColor: "#CBBBF2",
  },

  heroOrbOne: {
    position: "absolute",
    top: -83,
    right: -62,
    width: 225,
    height: 225,
    borderRadius: 113,
    backgroundColor:
      "rgba(255,255,255,0.24)",
  },

  heroOrbTwo: {
    position: "absolute",
    left: -70,
    bottom: -95,
    width: 215,
    height: 215,
    borderRadius: 108,
    backgroundColor:
      "rgba(255,255,255,0.18)",
  },

  heroCopy: {
    zIndex: 2,
    width: "72%",
  },

  heroEyebrow: {
    fontSize: 9,
    letterSpacing: 1.5,
    fontWeight: "900",
    color: "#5E5272",
  },

  heroTitle: {
    marginTop: 6,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "900",
    color: "#171419",
  },

  heroTitleSmall: {
    fontSize: 21,
    lineHeight: 28,
  },

  heroTitleTablet: {
    fontSize: 40,
    lineHeight: 47,
  },

  heroText: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 17,
    fontWeight: "700",
    color: "#5D5264",
  },

  heroIconCircle: {
    position: "absolute",
    top: 28,
    right: 23,
    width: 70,
    height: 70,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 6,
    borderColor:
      "rgba(255,255,255,0.78)",
    borderRadius: 35,
    backgroundColor:
      "rgba(255,255,255,0.48)",
  },

  heroIcon: {
    fontSize: 32,
  },

  cloudBadge: {
    alignSelf: "flex-start",
    marginTop: 10,
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
  },

  cloudBadgeIcon: {
    fontSize: 16,
  },

  cloudBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    color: "#514858",
  },

  metricRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 13,
  },

  metricCard: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 9,
    paddingVertical: 13,
    borderRadius: 21,
  },

  metricIcon: {
    fontSize: 20,
  },

  metricValue: {
    maxWidth: "100%",
    marginTop: 4,
    fontSize: 20,
    fontWeight: "900",
    color: "#2A252C",
  },

  metricLabel: {
    marginTop: 1,
    fontSize: 8,
    fontWeight: "800",
    color: "#756D78",
  },

  linkCard: {
    marginTop: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E1DCE5",
    borderRadius: 25,
    backgroundColor: "#FFFFFF",
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  linkIconCircle: {
    width: 45,
    height: 45,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 23,
    backgroundColor: "#EEE6FF",
  },

  linkIcon: {
    fontSize: 21,
  },

  cardHeaderCopy: {
    flex: 1,
    marginLeft: 10,
  },

  cardEyebrow: {
    fontSize: 8,
    letterSpacing: 1.3,
    fontWeight: "900",
    color: "#9B929F",
  },

  cardTitle: {
    marginTop: 2,
    fontSize: 16,
    fontWeight: "900",
    color: "#29242B",
  },

  helperText: {
    marginTop: 10,
    fontSize: 10,
    lineHeight: 15,
    fontWeight: "700",
    color: "#786F7B",
  },

  nameInputWrap: {
    minHeight: 57,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 11,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: "#D9D2DE",
    borderRadius: 19,
    backgroundColor: "#FBFAFC",
  },

  codeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 11,
  },

  codeInputWrap: {
    flex: 1,
    minHeight: 57,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: "#D9D2DE",
    borderRadius: 19,
    backgroundColor: "#FBFAFC",
  },

  codeIcon: {
    fontSize: 18,
  },

  codeInput: {
    flex: 1,
    minHeight: 53,
    marginLeft: 9,
    fontSize: 13,
    fontWeight: "800",
    color: "#28232B",
  },

  sendButton: {
    width: 57,
    height: 57,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 29,
    backgroundColor: "#1A171C",
  },

  sendButtonDisabled: {
    opacity: 0.6,
  },

  sendButtonPressed: {
    transform: [{ translateY: 2 }],
  },

  sendIcon: {
    fontSize: 21,
    fontWeight: "900",
    color: "#FFFFFF",
  },

  requestList: {
    gap: 8,
    marginTop: 12,
  },

  requestRow: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    padding: 9,
    borderRadius: 18,
    backgroundColor: "#FFF3D0",
  },

  requestIconCircle: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
  },

  requestIcon: {
    fontSize: 18,
  },

  requestCopy: {
    flex: 1,
    marginLeft: 9,
  },

  requestTitle: {
    fontSize: 10,
    fontWeight: "900",
    color: "#715D2E",
  },

  requestName: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: "900",
    color: "#715D2E",
  },

  requestId: {
    marginTop: 2,
    fontSize: 8,
    fontWeight: "700",
    color: "#89774D",
  },

  pendingBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },

  pendingText: {
    fontSize: 8,
    fontWeight: "900",
    color: "#A17012",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 11,
  },

  sectionEyebrow: {
    fontSize: 8,
    letterSpacing: 1.4,
    fontWeight: "900",
    color: "#968D99",
  },

  sectionTitle: {
    marginTop: 3,
    fontSize: 21,
    fontWeight: "900",
    color: "#1D191F",
  },

  childCount: {
    fontSize: 9,
    fontWeight: "800",
    color: "#837A86",
  },

  childrenRow: {
    gap: 9,
    paddingRight: 4,
  },

  childCard: {
    width: 112,
    minHeight: 135,
    alignItems: "center",
    padding: 11,
    borderWidth: 2,
    borderColor: "#E1DCE5",
    borderBottomWidth: 5,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
  },

  childCardActive: {
    borderColor: "#7553BA",
    backgroundColor: "#EEE6FF",
  },

  childAvatar: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 29,
    backgroundColor: "#F2EEF5",
  },

  childAvatarActive: {
    backgroundColor: "#FFFFFF",
  },

  childAvatarEmoji: {
    fontSize: 29,
  },

  childName: {
    maxWidth: "100%",
    marginTop: 8,
    fontSize: 11,
    fontWeight: "900",
    color: "#3D3740",
  },

  childNameActive: {
    color: "#593C99",
  },

  childClass: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: "700",
    color: "#847B87",
  },

  childClassActive: {
    color: "#7359A9",
  },

  selectedDot: {
    width: 7,
    height: 7,
    marginTop: 7,
    borderRadius: 4,
    backgroundColor: "#7553BA",
  },

  emptyCard: {
    alignItems: "center",
    padding: 22,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
  },

  emptyIconCircle: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 29,
    backgroundColor: "#EEE6FF",
  },

  emptyIcon: {
    fontSize: 28,
    fontWeight: "900",
    color: "#7553BA",
  },

  emptyTitle: {
    marginTop: 9,
    fontSize: 15,
    fontWeight: "900",
    color: "#2D282F",
  },

  emptyText: {
    maxWidth: 360,
    marginTop: 5,
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "700",
    color: "#776E79",
    textAlign: "center",
  },

  progressCard: {
    marginTop: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E1DCE5",
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
  },

  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  progressEyebrow: {
    fontSize: 8,
    letterSpacing: 1.3,
    fontWeight: "900",
    color: "#9B929F",
  },

  progressTitle: {
    marginTop: 3,
    fontSize: 18,
    fontWeight: "900",
    color: "#29242B",
  },

  classBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 15,
    backgroundColor: "#EEE6FF",
  },

  classBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    color: "#6545A8",
  },

  overallRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
  },

  progressRing: {
    width: 105,
    height: 105,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 11,
    borderColor: "#7553BA",
    borderRadius: 53,
    backgroundColor: "#EEE6FF",
  },

  progressRingInner: {
    width: 73,
    height: 73,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 37,
    backgroundColor: "#FFFFFF",
  },

  progressRingValue: {
    fontSize: 21,
    fontWeight: "900",
    color: "#593C99",
  },

  progressRingLabel: {
    marginTop: 1,
    fontSize: 7,
    fontWeight: "800",
    color: "#8C8291",
  },

  overallCopy: {
    flex: 1,
    marginLeft: 14,
  },

  selectedName: {
    maxWidth: "100%",
    fontSize: 20,
    fontWeight: "900",
    color: "#2A252C",
  },

  studentIdChip: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
    paddingHorizontal: 9,
    borderRadius: 16,
    backgroundColor: "#F2EEF5",
  },

  studentIdIcon: {
    fontSize: 13,
  },

  studentIdText: {
    flexShrink: 1,
    fontSize: 9,
    fontWeight: "900",
    color: "#655B69",
  },

  scoreRow: {
    flexDirection: "row",
    gap: 7,
    marginTop: 9,
  },

  scorePill: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    padding: 8,
    borderRadius: 16,
    backgroundColor: "#FBF9FC",
  },

  scoreIcon: {
    fontSize: 17,
  },

  scoreValue: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: "900",
    color: "#2D282F",
  },

  scoreLabel: {
    marginLeft: 6,
    marginTop: 1,
    fontSize: 7,
    fontWeight: "700",
    color: "#8B828E",
  },

  subjectSectionTitle: {
    marginTop: 20,
    marginBottom: 10,
    fontSize: 14,
    fontWeight: "900",
    color: "#332E35",
  },

  progressList: {
    gap: 9,
  },

  progressItem: {
    padding: 11,
    borderRadius: 18,
    backgroundColor: "#F8F6F9",
  },

  progressTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  progressCopy: {
    flex: 1,
    marginRight: 10,
  },

  progressLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#3A343D",
  },

  progressDetail: {
    marginTop: 2,
    fontSize: 8,
    fontWeight: "700",
    color: "#8A818D",
  },

  progressValue: {
    fontSize: 12,
    fontWeight: "900",
    color: "#7553BA",
  },

  track: {
    height: 8,
    marginTop: 8,
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: "#E6E0E8",
  },

  fill: {
    height: "100%",
    borderRadius: 4,
  },

  noProgressCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 18,
    backgroundColor: "#F7F4F9",
  },

  noProgressIcon: {
    fontSize: 23,
  },

  noProgressText: {
    flex: 1,
    marginLeft: 9,
    fontSize: 9,
    lineHeight: 14,
    fontWeight: "700",
    color: "#776E79",
  },

  backupCard: {
    minHeight: 86,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 13,
    borderRadius: 22,
    backgroundColor: "#E4F4E1",
  },

  backupIconCircle: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
  },

  backupIcon: {
    fontSize: 23,
  },

  backupCopy: {
    flex: 1,
    marginHorizontal: 10,
  },

  backupTitle: {
    fontSize: 12,
    fontWeight: "900",
    color: "#357C31",
  },

  backupText: {
    marginTop: 3,
    fontSize: 8,
    lineHeight: 13,
    fontWeight: "700",
    color: "#5A7F57",
  },

  activeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },

  activeBadgeText: {
    fontSize: 8,
    fontWeight: "900",
    color: "#3F8D3A",
  },

  accountCard: {
    marginTop: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: "#E1DCE5",
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
  },

  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 9,
  },

  accountIconCircle: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#F2EEF5",
  },

  accountIcon: {
    fontSize: 19,
  },

  accountEyebrow: {
    marginLeft: 9,
    fontSize: 8,
    letterSpacing: 1.2,
    fontWeight: "900",
    color: "#9B929F",
  },

  accountTitle: {
    marginLeft: 9,
    marginTop: 2,
    fontSize: 14,
    fontWeight: "900",
    color: "#332E35",
  },

  logoutButton: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "#F7F4F9",
  },

  logoutButtonDisabled: {
    opacity: 0.6,
  },

  logoutIcon: {
    fontSize: 19,
    color: "#7553BA",
  },

  logoutText: {
    flex: 1,
    marginLeft: 9,
    fontSize: 10,
    fontWeight: "900",
    color: "#514A54",
  },

  rowArrow: {
    marginTop: -2,
    fontSize: 24,
    color: "#8B828E",
  },

  deleteButton: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "#FFF0F0",
  },

  deleteIcon: {
    fontSize: 18,
  },

  deleteText: {
    flex: 1,
    marginLeft: 9,
    fontSize: 10,
    fontWeight: "900",
    color: "#A64E4E",
  },
});