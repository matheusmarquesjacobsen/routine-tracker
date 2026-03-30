import { Feather, Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { useJournal } from "@/context/JournalContext";
import { Task, useRoutine } from "@/context/RoutineContext";

type TimeOfDay = "morning" | "afternoon" | "evening" | "anytime";

const TIME_LABELS: Record<TimeOfDay, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Anytime",
};

type FeatherName = ComponentProps<typeof Feather>["name"];

const TIME_ICONS: Record<TimeOfDay, FeatherName> = {
  morning: "sunrise",
  afternoon: "sun",
  evening: "moon",
  anytime: "clock",
};

function TaskItem({
  task,
  colors,
  onToggle,
  onDelete,
}: {
  task: Task;
  colors: typeof Colors.light;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const checkAnim = useRef(new Animated.Value(task.completed ? 1 : 0)).current;

  const handleToggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.96,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
    Animated.timing(checkAnim, {
      toValue: task.completed ? 0 : 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
    onToggle();
  };

  const checkScale = checkAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        onPress={handleToggle}
        style={[
          styles.taskCard,
          {
            backgroundColor: colors.surface,
            borderColor: task.completed ? colors.success + "40" : colors.border,
            shadowColor: colors.shadow,
          },
        ]}
        testID={`task-${task.id}`}
      >
        <View
          style={[
            styles.checkbox,
            {
              borderColor: task.completed ? colors.success : colors.border,
              backgroundColor: task.completed
                ? colors.success
                : "transparent",
            },
          ]}
        >
          <Animated.View style={{ transform: [{ scale: checkScale }] }}>
            <Feather name="check" size={14} color="#fff" />
          </Animated.View>
        </View>

        <View style={styles.taskContent}>
          <Text
            style={[
              styles.taskTitle,
              {
                color: task.completed ? colors.textMuted : colors.text,
                textDecorationLine: task.completed ? "line-through" : "none",
              },
            ]}
            numberOfLines={1}
          >
            {task.title}
          </Text>
          {task.description ? (
            <Text
              style={[styles.taskDesc, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {task.description}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onDelete();
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          testID={`delete-${task.id}`}
        >
          <Feather name="trash-2" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </Pressable>
    </Animated.View>
  );
}

function SectionHeader({
  timeOfDay,
  colors,
}: {
  timeOfDay: TimeOfDay;
  colors: typeof Colors.light;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Feather
        name={TIME_ICONS[timeOfDay]}
        size={13}
        color={colors.textMuted}
      />
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        {TIME_LABELS[timeOfDay]}
      </Text>
    </View>
  );
}

function AddTaskModal({
  visible,
  colors,
  onClose,
  onAdd,
}: {
  visible: boolean;
  colors: typeof Colors.light;
  onClose: () => void;
  onAdd: (task: Omit<Task, "id" | "completed" | "order">) => void;
}) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("morning");
  const insets = useSafeAreaInsets();

  const handleAdd = () => {
    if (!title.trim()) return;
    onAdd({ title: title.trim(), description: desc.trim() || undefined, timeOfDay });
    setTitle("");
    setDesc("");
    setTimeOfDay("morning");
    onClose();
  };

  const times: TimeOfDay[] = ["morning", "afternoon", "evening", "anytime"];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: colors.background,
              paddingBottom: insets.bottom + 20,
            },
          ]}
        >
          <View
            style={[styles.modalHandle, { backgroundColor: colors.border }]}
          />
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              New task
            </Text>
            <TouchableOpacity onPress={onClose} testID="close-modal">
              <Feather name="x" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <TextInput
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
            placeholder="Task title"
            placeholderTextColor={colors.textMuted}
            value={title}
            onChangeText={setTitle}
            autoFocus
            returnKeyType="next"
            testID="task-title-input"
          />

          <TextInput
            style={[
              styles.input,
              styles.inputDesc,
              {
                color: colors.text,
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
            placeholder="Description (optional)"
            placeholderTextColor={colors.textMuted}
            value={desc}
            onChangeText={setDesc}
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
          />

          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            Time of day
          </Text>
          <View style={styles.timeRow}>
            {times.map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setTimeOfDay(t)}
                style={[
                  styles.timeChip,
                  {
                    backgroundColor:
                      timeOfDay === t
                        ? colors.tint
                        : colors.surfaceSecondary,
                    borderColor:
                      timeOfDay === t ? colors.tint : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.timeChipText,
                    {
                      color: timeOfDay === t ? "#fff" : colors.textSecondary,
                    },
                  ]}
                >
                  {TIME_LABELS[t]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[
              styles.addBtn,
              {
                backgroundColor: title.trim() ? colors.tint : colors.border,
              },
            ]}
            onPress={handleAdd}
            disabled={!title.trim()}
            testID="confirm-add-task"
          >
            <Text style={styles.addBtnText}>Add task</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function TodayScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const { tasks, todayCompleted, todayTotal, toggleTask, deleteTask, addTask } =
    useRoutine();
  const { saveCheckIn, todayCheckIn } = useJournal();
  const insets = useSafeAreaInsets();
  const [showAdd, setShowAdd] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  const progress = todayTotal > 0 ? todayCompleted / todayTotal : 0;
  const progressAnim = useRef(new Animated.Value(progress)).current;

  React.useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 400,
      useNativeDriver: false,
    }).start();
  }, [progress]);

  const grouped = React.useMemo(() => {
    const order: TimeOfDay[] = ["morning", "afternoon", "evening", "anytime"];
    const map: Partial<Record<TimeOfDay, Task[]>> = {};
    for (const t of order) {
      const items = tasks.filter((task) => task.timeOfDay === t);
      if (items.length > 0) map[t] = items;
    }
    return map;
  }, [tasks]);

  type SectionItem =
    | { type: "header"; timeOfDay: TimeOfDay }
    | { type: "task"; task: Task };

  const sections: SectionItem[] = React.useMemo(() => {
      const order: TimeOfDay[] = ["morning", "afternoon", "evening", "anytime"];
      const result: SectionItem[] = [];
      for (const t of order) {
        const items = grouped[t];
        if (items && items.length > 0) {
          result.push({ type: "header", timeOfDay: t });
          for (const task of items) {
            result.push({ type: "task", task });
          }
        }
      }
      return result;
    }, [grouped]);

  const handleCheckIn = async () => {
    if (checkingIn) return;
    setCheckingIn(true);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveCheckIn(todayCompleted, todayTotal);
    setCheckingIn(false);
  };

  const today = new Date();
  const dateStr = today.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const isCheckInCurrent =
    todayCheckIn !== null &&
    todayCheckIn.completed_count === todayCompleted &&
    todayCheckIn.total_count === todayTotal;

  const isWeb = Platform.OS === "web";

  const CheckInFooter = (
    <View
      style={[
        checkInStyles.footer,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          marginBottom: isWeb ? 34 + 84 : insets.bottom + 100,
        },
      ]}
    >
      <View style={checkInStyles.row}>
        <View style={[checkInStyles.iconWrap, { backgroundColor: colors.tint + "18" }]}>
          <Feather name="cloud" size={16} color={colors.tint} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[checkInStyles.title, { color: colors.text }]}>
            {isCheckInCurrent ? "Check-in saved" : "Save today's check-in"}
          </Text>
          <Text style={[checkInStyles.sub, { color: colors.textMuted }]}>
            {isCheckInCurrent
              ? `${todayCompleted}/${todayTotal} tasks synced to Supabase`
              : "Sync your progress to the cloud"}
          </Text>
        </View>
        {isCheckInCurrent ? (
          <Feather name="check-circle" size={20} color={colors.success} />
        ) : (
          <TouchableOpacity
            onPress={handleCheckIn}
            disabled={checkingIn || todayTotal === 0}
            style={[
              checkInStyles.btn,
              {
                backgroundColor:
                  todayTotal === 0 ? colors.surfaceSecondary : colors.tint,
              },
            ]}
          >
            {checkingIn ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={checkInStyles.btnText}>Check in</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background }]}
    >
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
        <View>
          <Text style={[styles.dateText, { color: colors.textMuted }]}>
            {dateStr}
          </Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Today
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowAdd(true);
          }}
          style={[styles.addButton, { backgroundColor: colors.tint }]}
          testID="add-task-button"
        >
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.progressSection,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            shadowColor: colors.shadow,
          },
        ]}
      >
        <View style={styles.progressTop}>
          <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>
            Completed
          </Text>
          <Text style={[styles.progressCount, { color: colors.text }]}>
            {todayCompleted}
            <Text style={{ color: colors.textMuted }}>/{todayTotal}</Text>
          </Text>
        </View>
        <View
          style={[styles.progressBar, { backgroundColor: colors.surfaceSecondary }]}
        >
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor:
                  progress === 1 ? colors.success : colors.tint,
                width: progressAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0%", "100%"],
                }),
              },
            ]}
          />
        </View>
        {progress === 1 && todayTotal > 0 && (
          <Text style={[styles.doneText, { color: colors.success }]}>
            All done today!
          </Text>
        )}
      </View>

      <FlatList
        data={sections}
        keyExtractor={(item, i) =>
          item.type === "header" ? `h-${item.timeOfDay}` : `t-${item.task.id}`
        }
        renderItem={({ item }) => {
          if (item.type === "header") {
            return (
              <SectionHeader timeOfDay={item.timeOfDay} colors={colors} />
            );
          }
          return (
            <TaskItem
              task={item.task}
              colors={colors}
              onToggle={() => toggleTask(item.task.id)}
              onDelete={() => deleteTask(item.task.id)}
            />
          );
        }}
        contentContainerStyle={styles.list}
        ListFooterComponent={CheckInFooter}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons
              name="checkmark-circle-outline"
              size={48}
              color={colors.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
              No tasks yet
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
              Tap + to add your first routine task
            </Text>
          </View>
        }
        scrollEnabled={sections.length > 0}
        showsVerticalScrollIndicator={false}
      />

      <AddTaskModal
        visible={showAdd}
        colors={colors}
        onClose={() => setShowAdd(false)}
        onAdd={addTask}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dateText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  progressSection: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    borderRadius: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 3,
    elevation: 2,
  },
  progressTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 10,
  },
  progressLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  progressCount: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
  },
  doneText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    marginTop: 8,
    textAlign: "center",
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 2,
    elevation: 1,
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    marginBottom: 1,
  },
  taskDesc: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginTop: 8,
  },
  emptyDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  /* modal */
  modalContainer: {
    flex: 1,
    padding: 20,
    paddingTop: 12,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
  inputDesc: {
    fontSize: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 10,
    marginTop: 4,
  },
  timeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 24,
  },
  timeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  timeChipText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  addBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  addBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});

const checkInStyles = StyleSheet.create({
  footer: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  sub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 80,
    alignItems: "center",
  },
  btnText: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});
