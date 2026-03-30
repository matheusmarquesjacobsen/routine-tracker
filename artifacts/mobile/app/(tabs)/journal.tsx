import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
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
import type { Goal, Reflection } from "@/lib/supabase";

type FeatherName = ComponentProps<typeof Feather>["name"];

const MOODS: { value: Reflection["mood"]; label: string; emoji: string }[] = [
  { value: 1, label: "Rough", emoji: "😔" },
  { value: 2, label: "Meh", emoji: "😐" },
  { value: 3, label: "Okay", emoji: "🙂" },
  { value: 4, label: "Good", emoji: "😊" },
  { value: 5, label: "Great", emoji: "🤩" },
];

function localTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  const today = localTodayString();
  if (dateStr === today) return "Today";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  if (dateStr === yStr) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function SectionHeader({ title, colors }: { title: string; colors: typeof Colors.light }) {
  return (
    <Text style={[sectionStyles.header, { color: colors.textMuted }]}>{title}</Text>
  );
}

const sectionStyles = StyleSheet.create({
  header: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 8,
    marginTop: 20,
    paddingHorizontal: 20,
  },
});

function ReflectionCard({ colors }: { colors: typeof Colors.light }) {
  const { todayReflection, saveReflection, isLoading } = useJournal();
  const [content, setContent] = useState(todayReflection?.content ?? "");
  const [mood, setMood] = useState<Reflection["mood"]>(todayReflection?.mood ?? 3);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (todayReflection) {
      setContent(todayReflection.content);
      setMood(todayReflection.mood);
    }
  }, [todayReflection]);

  const handleSave = async () => {
    if (!content.trim()) {
      Alert.alert("Empty reflection", "Write something before saving.");
      return;
    }
    setSaving(true);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveReflection(content, mood);
    setSaving(false);
  };

  const isSaved =
    todayReflection?.content === content.trim() && todayReflection?.mood === mood;

  return (
    <View
      style={[
        cardStyles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[cardStyles.cardTitle, { color: colors.text }]}>Today's Reflection</Text>
      <View style={cardStyles.moodRow}>
        {MOODS.map((m) => (
          <TouchableOpacity
            key={m.value}
            onPress={() => {
              Haptics.selectionAsync();
              setMood(m.value);
            }}
            style={[
              cardStyles.moodBtn,
              mood === m.value && {
                backgroundColor: colors.tint + "22",
                borderColor: colors.tint,
              },
              mood !== m.value && { borderColor: colors.border },
            ]}
          >
            <Text style={cardStyles.moodEmoji}>{m.emoji}</Text>
            <Text
              style={[
                cardStyles.moodLabel,
                { color: mood === m.value ? colors.tint : colors.textMuted },
              ]}
            >
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput
        value={content}
        onChangeText={setContent}
        placeholder="How did your day go? What are you grateful for?"
        placeholderTextColor={colors.textMuted}
        multiline
        style={[
          cardStyles.input,
          {
            color: colors.text,
            borderColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
        textAlignVertical="top"
      />
      {!isSaved && (
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving || isLoading}
          style={[cardStyles.saveBtn, { backgroundColor: colors.tint }]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Feather name="check" size={15} color="#fff" />
              <Text style={cardStyles.saveBtnText}>Save reflection</Text>
            </>
          )}
        </TouchableOpacity>
      )}
      {isSaved && todayReflection && (
        <View style={cardStyles.savedRow}>
          <Feather name="check-circle" size={14} color={colors.success} />
          <Text style={[cardStyles.savedText, { color: colors.success }]}>Saved</Text>
        </View>
      )}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  moodRow: {
    flexDirection: "row",
    gap: 6,
    justifyContent: "space-between",
  },
  moodBtn: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  moodEmoji: {
    fontSize: 20,
  },
  moodLabel: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    minHeight: 100,
    lineHeight: 20,
  },
  saveBtn: {
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  saveBtnText: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    justifyContent: "center",
  },
  savedText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
});

function AddGoalModal({
  visible,
  onClose,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  colors: typeof Colors.light;
}) {
  const { addGoal } = useJournal();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setTitle("");
    setDescription("");
    setSaving(false);
  };

  const handleAdd = async () => {
    if (!title.trim()) {
      Alert.alert("Missing title", "Please enter a goal title.");
      return;
    }
    setSaving(true);
    await addGoal(title, description || undefined);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSaving(false);
    reset();
    onClose();
  };

  if (!visible) return null;

  return (
    <View style={[modalStyles.overlay]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => { reset(); onClose(); }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={modalStyles.sheetWrapper}
      >
        <View
          style={[
            modalStyles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={modalStyles.handle} />
          <Text style={[modalStyles.title, { color: colors.text }]}>New Goal</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What do you want to achieve?"
            placeholderTextColor={colors.textMuted}
            style={[
              modalStyles.input,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
            autoFocus
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Details or why it matters (optional)"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              modalStyles.input,
              modalStyles.textArea,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
            textAlignVertical="top"
          />
          <View style={modalStyles.actions}>
            <TouchableOpacity
              onPress={() => { reset(); onClose(); }}
              style={[modalStyles.cancelBtn, { borderColor: colors.border }]}
            >
              <Text style={[modalStyles.cancelText, { color: colors.textMuted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleAdd}
              disabled={saving}
              style={[modalStyles.addBtn, { backgroundColor: colors.tint }]}
            >
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={modalStyles.addBtnText}>Add Goal</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
    zIndex: 100,
  },
  sheetWrapper: {
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    gap: 12,
    paddingBottom: 36,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#ccc",
    alignSelf: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  textArea: {
    minHeight: 80,
    lineHeight: 20,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelText: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
  },
  addBtn: {
    flex: 2,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  addBtnText: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
});

function GoalRow({ goal, colors }: { goal: Goal; colors: typeof Colors.light }) {
  const { updateGoalStatus, deleteGoal } = useJournal();
  const isDone = goal.status === "completed";

  const handleToggle = async () => {
    await Haptics.selectionAsync();
    await updateGoalStatus(goal.id, isDone ? "active" : "completed");
  };

  const handleDelete = () => {
    Alert.alert("Delete goal?", `"${goal.title}" will be permanently removed.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteGoal(goal.id),
      },
    ]);
  };

  return (
    <View
      style={[
        goalStyles.row,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <TouchableOpacity onPress={handleToggle} style={goalStyles.checkArea}>
        <View
          style={[
            goalStyles.checkbox,
            isDone
              ? { backgroundColor: colors.success, borderColor: colors.success }
              : { borderColor: colors.border },
          ]}
        >
          {isDone && <Feather name="check" size={12} color="#fff" />}
        </View>
      </TouchableOpacity>
      <View style={goalStyles.content}>
        <Text
          style={[
            goalStyles.title,
            { color: isDone ? colors.textMuted : colors.text },
            isDone && goalStyles.strikethrough,
          ]}
          numberOfLines={2}
        >
          {goal.title}
        </Text>
        {goal.description ? (
          <Text style={[goalStyles.desc, { color: colors.textMuted }]} numberOfLines={1}>
            {goal.description}
          </Text>
        ) : null}
        {goal.target_date ? (
          <View style={goalStyles.dateRow}>
            <Feather name="calendar" size={11} color={colors.textMuted} />
            <Text style={[goalStyles.dateText, { color: colors.textMuted }]}>
              {formatDate(goal.target_date)}
            </Text>
          </View>
        ) : null}
      </View>
      <TouchableOpacity onPress={handleDelete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Feather name="x" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

const goalStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 8,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  checkArea: {
    padding: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    lineHeight: 20,
  },
  strikethrough: {
    textDecorationLine: "line-through",
  },
  desc: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  dateText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
});

function PastReflectionRow({ reflection, colors }: { reflection: Reflection; colors: typeof Colors.light }) {
  const mood = MOODS.find((m) => m.value === reflection.mood);
  const isToday = reflection.date === localTodayString();

  return (
    <View
      style={[
        pastStyles.row,
        { backgroundColor: colors.surface, borderColor: colors.border },
        isToday && { borderColor: colors.tint + "44" },
      ]}
    >
      <View style={pastStyles.left}>
        <Text style={pastStyles.emoji}>{mood?.emoji ?? "🙂"}</Text>
      </View>
      <View style={pastStyles.content}>
        <View style={pastStyles.header}>
          <Text style={[pastStyles.date, { color: colors.textSecondary }]}>
            {formatDate(reflection.date)}
          </Text>
          {isToday && (
            <View style={[pastStyles.todayBadge, { backgroundColor: colors.tint + "22" }]}>
              <Text style={[pastStyles.todayBadgeText, { color: colors.tint }]}>Today</Text>
            </View>
          )}
        </View>
        <Text style={[pastStyles.content_, { color: colors.text }]} numberOfLines={2}>
          {reflection.content}
        </Text>
      </View>
    </View>
  );
}

const pastStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  left: {
    paddingTop: 2,
  },
  emoji: {
    fontSize: 22,
  },
  content: {
    flex: 1,
    gap: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  date: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  todayBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  todayBadgeText: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
  },
  content_: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
});

export default function JournalScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const { goals, reflections, isLoading, error, refresh } = useJournal();
  const [showAddGoal, setShowAddGoal] = useState(false);

  const activeGoals = goals.filter((g) => g.status === "active");
  const completedGoals = goals.filter((g) => g.status === "completed");
  const pastReflections = reflections.slice(0, 10);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AddGoalModal
        visible={showAddGoal}
        onClose={() => setShowAddGoal(false)}
        colors={colors}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.titleRow}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>Journal</Text>
          {isLoading && (
            <ActivityIndicator size="small" color={colors.tint} />
          )}
        </View>

        {error ? (
          <View style={[styles.errorBanner, { backgroundColor: "#FF453A22" }]}>
            <Feather name="alert-circle" size={14} color="#FF453A" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={refresh}>
              <Text style={[styles.retryText, { color: colors.tint }]}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <SectionHeader title="Reflection" colors={colors} />
        <ReflectionCard colors={colors} />

        <View style={styles.goalsSectionHeader}>
          <SectionHeader title={`Goals · ${activeGoals.length}`} colors={colors} />
          <TouchableOpacity
            onPress={() => setShowAddGoal(true)}
            style={[styles.addGoalBtn, { backgroundColor: colors.tint }]}
          >
            <Feather name="plus" size={14} color="#fff" />
            <Text style={styles.addGoalText}>Add</Text>
          </TouchableOpacity>
        </View>

        {activeGoals.length === 0 && !isLoading && (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Feather name="target" size={28} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.textMuted }]}>No active goals yet</Text>
            <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>Tap "Add" to set your first goal.</Text>
          </View>
        )}

        {activeGoals.map((g) => (
          <GoalRow key={g.id} goal={g} colors={colors} />
        ))}

        {completedGoals.length > 0 && (
          <>
            <SectionHeader title={`Completed · ${completedGoals.length}`} colors={colors} />
            {completedGoals.map((g) => (
              <GoalRow key={g.id} goal={g} colors={colors} />
            ))}
          </>
        )}

        {pastReflections.length > 0 && (
          <>
            <SectionHeader title="Past Reflections" colors={colors} />
            {pastReflections.map((r) => (
              <PastReflectionRow key={r.id} reflection={r} colors={colors} />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  screenTitle: {
    fontSize: 34,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  errorText: {
    flex: 1,
    color: "#FF453A",
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  retryText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  goalsSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 20,
  },
  addGoalBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  addGoalText: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  emptyCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  emptyDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});
