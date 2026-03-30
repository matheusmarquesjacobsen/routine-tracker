import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { Task, useRoutine } from "@/context/RoutineContext";

type FeatherName = ComponentProps<typeof Feather>["name"];

function SettingsRow({
  icon,
  label,
  sublabel,
  color,
  onPress,
  colors,
  testId,
}: {
  icon: FeatherName;
  label: string;
  sublabel?: string;
  color?: string;
  onPress: () => void;
  colors: typeof Colors.light;
  testId?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        rowStyles.row,
        { borderBottomColor: colors.border },
      ]}
      testID={testId}
    >
      <View
        style={[
          rowStyles.iconWrap,
          { backgroundColor: (color || colors.tint) + "18" },
        ]}
      >
        <Feather
          name={icon}
          size={16}
          color={color || colors.tint}
        />
      </View>
      <View style={rowStyles.textWrap}>
        <Text
          style={[
            rowStyles.label,
            { color: color || colors.text },
          ]}
        >
          {label}
        </Text>
        {sublabel && (
          <Text style={[rowStyles.sublabel, { color: colors.textMuted }]}>
            {sublabel}
          </Text>
        )}
      </View>
      <Feather name="chevron-right" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  label: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  sublabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
});

function TaskSettingsRow({
  task,
  colors,
  onDelete,
}: {
  task: Task;
  colors: typeof Colors.light;
  onDelete: () => void;
}) {
  const TIME_ICONS: Record<Task["timeOfDay"], FeatherName> = {
    morning: "sunrise",
    afternoon: "sun",
    evening: "moon",
    anytime: "clock",
  };
  return (
    <View
      style={[
        taskRowStyles.row,
        { borderBottomColor: colors.border },
      ]}
    >
      <View
        style={[
          taskRowStyles.iconWrap,
          { backgroundColor: colors.tint + "18" },
        ]}
      >
        <Feather
          name={TIME_ICONS[task.timeOfDay]}
          size={14}
          color={colors.tint}
        />
      </View>
      <View style={taskRowStyles.textWrap}>
        <Text style={[taskRowStyles.title, { color: colors.text }]}>
          {task.title}
        </Text>
        <Text style={[taskRowStyles.sub, { color: colors.textMuted }]}>
          {task.timeOfDay.charAt(0).toUpperCase() + task.timeOfDay.slice(1)}
          {task.description ? ` · ${task.description}` : ""}
        </Text>
      </View>
      <TouchableOpacity
        onPress={onDelete}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Feather name="x" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

const taskRowStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: { flex: 1 },
  title: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  sub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
});

function SectionCard({
  title,
  children,
  colors,
}: {
  title: string;
  children: React.ReactNode;
  colors: typeof Colors.light;
}) {
  return (
    <View style={sectionStyles.wrap}>
      <Text style={[sectionStyles.title, { color: colors.textMuted }]}>
        {title}
      </Text>
      <View
        style={[
          sectionStyles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            shadowColor: colors.shadow,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const sectionStyles = StyleSheet.create({
  wrap: { gap: 6 },
  title: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    paddingHorizontal: 4,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 3,
    elevation: 2,
  },
});

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const { tasks, deleteTask, resetToday } = useRoutine();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const [showTasks, setShowTasks] = useState(false);

  const handleResetToday = () => {
    Alert.alert(
      "Reset today's tasks",
      "This will mark all tasks as incomplete for today.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning
            );
            resetToday();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: isWeb ? 67 : insets.top + 12,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Settings
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: isWeb ? 34 + 84 : insets.bottom + 100,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <SectionCard title="Routine" colors={colors}>
          <SettingsRow
            icon={showTasks ? "chevron-up" : "list"}
            label="Manage tasks"
            sublabel={`${tasks.length} tasks configured`}
            colors={colors}
            onPress={() => setShowTasks((s) => !s)}
            testId="manage-tasks"
          />
          {showTasks &&
            tasks.map((task) => (
              <TaskSettingsRow
                key={task.id}
                task={task}
                colors={colors}
                onDelete={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  deleteTask(task.id);
                }}
              />
            ))}
        </SectionCard>

        <SectionCard title="Daily reset" colors={colors}>
          <SettingsRow
            icon="refresh-cw"
            label="Reset today"
            sublabel="Mark all tasks as incomplete"
            onPress={handleResetToday}
            colors={colors}
            testId="reset-today"
          />
        </SectionCard>

        <SectionCard title="About" colors={colors}>
          <View
            style={[
              rowStyles.row,
              { borderBottomColor: colors.border },
            ]}
          >
            <View
              style={[
                rowStyles.iconWrap,
                { backgroundColor: colors.tint + "18" },
              ]}
            >
              <Feather name="info" size={16} color={colors.tint} />
            </View>
            <View style={rowStyles.textWrap}>
              <Text style={[rowStyles.label, { color: colors.text }]}>
                Rotina
              </Text>
              <Text style={[rowStyles.sublabel, { color: colors.textMuted }]}>
                Version 1.0.0 · Daily routine tracker
              </Text>
            </View>
          </View>
        </SectionCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 20,
  },
});
