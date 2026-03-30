import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { DayRecord, useRoutine } from "@/context/RoutineContext";

function todayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type FeatherName = ComponentProps<typeof Feather>["name"];

function StatCard({
  label,
  value,
  icon,
  color,
  colors,
}: {
  label: string;
  value: string;
  icon: FeatherName;
  color: string;
  colors: typeof Colors.light;
}) {
  return (
    <View
      style={[
        statStyles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          shadowColor: colors.shadow,
        },
      ]}
    >
      <View style={[statStyles.iconWrap, { backgroundColor: color + "20" }]}>
        <Feather name={icon} size={18} color={color} />
      </View>
      <Text style={[statStyles.value, { color: colors.text }]}>{value}</Text>
      <Text style={[statStyles.label, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 3,
    elevation: 2,
    alignItems: "center",
    gap: 6,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  value: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});

function CalendarGrid({
  history,
  colors,
}: {
  history: DayRecord[];
  colors: typeof Colors.light;
}) {
  const historyMap = React.useMemo(() => {
    const map: Record<string, DayRecord> = {};
    for (const d of history) map[d.date] = d;
    return map;
  }, [history]);

  const days = React.useMemo(() => {
    const result: { date: string; record?: DayRecord }[] = [];
    const today = new Date();
    for (let i = 89; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day}`;
      result.push({ date: dateStr, record: historyMap[dateStr] });
    }
    return result;
  }, [historyMap]);

  const weeks: { date: string; record?: DayRecord }[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }

  const today = todayString();

  return (
    <View style={calStyles.container}>
      {weeks.map((week, wi) => (
        <View key={wi} style={calStyles.week}>
          {week.map((day, di) => {
            const isToday = day.date === today;
            const pct =
              day.record && day.record.totalCount > 0
                ? day.record.completedCount / day.record.totalCount
                : 0;
            const hasRecord = !!day.record;
            const isPerfect =
              hasRecord &&
              day.record!.completedCount === day.record!.totalCount &&
              day.record!.totalCount > 0;

            let bg = colors.surfaceSecondary;
            if (isPerfect) bg = colors.tint;
            else if (pct > 0.5) bg = colors.tint + "80";
            else if (pct > 0) bg = colors.tint + "40";

            return (
              <View
                key={di}
                style={[
                  calStyles.day,
                  {
                    backgroundColor: bg,
                    borderWidth: isToday ? 2 : 0,
                    borderColor: colors.tint,
                  },
                ]}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const calStyles = StyleSheet.create({
  container: {
    flexDirection: "column",
    gap: 4,
  },
  week: {
    flexDirection: "row",
    gap: 4,
  },
  day: {
    width: 28,
    height: 28,
    borderRadius: 6,
    flex: 1,
  },
});

function RecentDay({
  record,
  colors,
}: {
  record: DayRecord;
  colors: typeof Colors.light;
}) {
  const pct =
    record.totalCount > 0 ? record.completedCount / record.totalCount : 0;
  const isPerfect = pct === 1;
  const d = new Date(record.date + "T00:00:00");
  const label = d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <View
      style={[
        recentStyles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={recentStyles.left}>
        <Text style={[recentStyles.date, { color: colors.text }]}>{label}</Text>
        <Text style={[recentStyles.count, { color: colors.textMuted }]}>
          {record.completedCount}/{record.totalCount} tasks
        </Text>
      </View>
      <View style={recentStyles.right}>
        <View
          style={[
            recentStyles.pctBar,
            { backgroundColor: colors.surfaceSecondary },
          ]}
        >
          <View
            style={[
              recentStyles.pctFill,
              {
                width: `${Math.round(pct * 100)}%` as `${number}%`,
                backgroundColor: isPerfect ? colors.success : colors.tint,
              },
            ]}
          />
        </View>
        <Text style={[recentStyles.pctText, { color: colors.textSecondary }]}>
          {Math.round(pct * 100)}%
        </Text>
      </View>
      {isPerfect && (
        <Feather name="star" size={14} color={colors.accent} style={{ marginLeft: 8 }} />
      )}
    </View>
  );
}

const recentStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  left: {
    flex: 1,
  },
  date: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  count: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pctBar: {
    width: 80,
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  pctFill: {
    height: 4,
    borderRadius: 2,
  },
  pctText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    width: 36,
    textAlign: "right",
  },
});

export default function ProgressScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const { history, streak, todayCompleted, todayTotal } = useRoutine();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const allTime = React.useMemo(() => {
    const totalDays = history.filter((h) => h.totalCount > 0).length;
    const perfectDays = history.filter(
      (h) => h.completedCount === h.totalCount && h.totalCount > 0
    ).length;
    const completedTasks = history.reduce(
      (sum, h) => sum + h.completedCount,
      0
    );
    return { totalDays, perfectDays, completedTasks };
  }, [history]);

  const recentHistory = history.slice(0, 14);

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
          Progress
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: isWeb ? 34 + 84 : insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statsRow}>
          <StatCard
            label="Day streak"
            value={streak.toString()}
            icon="zap"
            color={colors.accent}
            colors={colors}
          />
          <StatCard
            label="Perfect days"
            value={allTime.perfectDays.toString()}
            icon="star"
            color={colors.tint}
            colors={colors}
          />
          <StatCard
            label="Done today"
            value={`${todayCompleted}/${todayTotal}`}
            icon="check-circle"
            color={colors.success}
            colors={colors}
          />
        </View>

        <View
          style={[
            styles.section,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              shadowColor: colors.shadow,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Last 90 days
          </Text>
          <Text style={[styles.sectionSub, { color: colors.textMuted }]}>
            Darker = more completed
          </Text>
          <CalendarGrid history={history} colors={colors} />
        </View>

        {recentHistory.length > 0 && (
          <View style={styles.recentSection}>
            <Text style={[styles.recentTitle, { color: colors.text }]}>
              Recent days
            </Text>
            {recentHistory.map((record) => (
              <RecentDay key={record.date} record={record} colors={colors} />
            ))}
          </View>
        )}

        {history.length === 0 && (
          <View style={styles.empty}>
            <Feather name="bar-chart-2" size={40} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
              No history yet
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
              Complete tasks to start building your streak
            </Text>
          </View>
        )}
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
    gap: 16,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  section: {
    borderRadius: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 3,
    elevation: 2,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  sectionSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginBottom: 8,
  },
  recentSection: {
    gap: 0,
  },
  recentTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 40,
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
    paddingHorizontal: 20,
  },
});
