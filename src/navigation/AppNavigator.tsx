import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import type { RootStackParamList } from "./routes";
import ClassSelectionScreen from "../features/learning/screens/ClassSelectionScreen";
import SubjectSelectionScreen from "../features/learning/screens/SubjectSelectionScreen";
import ChapterPathScreen from "../features/learning/screens/ChapterPathScreen";
import LessonPlayerScreenV2 from "../features/learning/screens/LessonPlayerScreenV2";
import ProgressScreenV2 from "../features/progress/screens/ProgressScreenV2";
import DonationScreen from "../features/donation/screens/DonationScreen";
import SettingsScreen from "../features/settings/screens/SettingsScreen";
import AdultGateScreen from "../features/parent/screens/AdultGateScreen";
import ParentDashboardScreen from "../features/parent/screens/ParentDashboardScreen";
import LoginScreen from "../features/auth/screens/LoginScreen";
import RegisterScreen from "../features/auth/screens/RegisterScreen";
import ForgotPasswordScreen from "../features/auth/screens/ForgotPasswordScreen";
import AdminLoginScreen from "../features/admin/screens/AdminLoginScreen";
import LiveOverview from "../features/admin/components/LiveOverview";
import AdminContentEditorScreenV2 from "../features/admin/screens/AdminContentEditorScreenV2";
import AdminQuizEditorScreen from "../features/admin/screens/AdminQuizEditorScreen";

const Stack =
  createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="ClassSelection"
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        contentStyle: {
          backgroundColor: "#F6F3F8",
        },
      }}
    >
      <Stack.Screen
        name="ClassSelection"
        component={ClassSelectionScreen}
      />
      <Stack.Screen
        name="Subjects"
        component={SubjectSelectionScreen}
      />
      <Stack.Screen
        name="ChapterPath"
        component={ChapterPathScreen}
      />
      <Stack.Screen
        name="Lesson"
        component={LessonPlayerScreenV2}
      />
      <Stack.Screen
        name="Progress"
        component={ProgressScreenV2}
      />
      <Stack.Screen
        name="Donation"
        component={DonationScreen}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
      />

      <Stack.Screen
        name="AdultGate"
        component={AdultGateScreen}
        options={{
          presentation: "modal",
          animation: "slide_from_bottom",
        }}
      />

      <Stack.Screen
        name="Login"
        component={LoginScreen}
      />
      <Stack.Screen
        name="Register"
        component={RegisterScreen}
      />
      <Stack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
      />
      <Stack.Screen
        name="ParentDashboard"
        component={ParentDashboardScreen}
      />

      <Stack.Screen
        name="AdminLogin"
        component={AdminLoginScreen}
      />
      <Stack.Screen
        name="AdminDashboard"
        component={LiveOverview}
      />
      <Stack.Screen
        name="AdminContentEditor"
        component={AdminContentEditorScreenV2}
      />
      <Stack.Screen
        name="AdminQuizEditor"
        component={AdminQuizEditorScreen}
      />
    </Stack.Navigator>
  );
}
