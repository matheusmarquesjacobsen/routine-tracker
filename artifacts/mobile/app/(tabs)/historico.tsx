import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { supabase } from "@/lib/supabase";
import type { Checkin, Reflexao } from "@/lib/supabase";

type FeatherName = ComponentProps<typeof Feather>["name"];
type SubTab = "Quantitativo" | "Qualitativo";
type Period = "7d" | "30d" | "3m" | "Ano";

const PERIOD_DAYS: Record<Period, number> = {
  "7d": 7,
  "30d": 30,
  "3m": 90,
  "Ano": 365,
};

function localDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

// ── Sub-tab bar ─────────────────────────────────────────────────────────────
function SubTabBar<T extends string>({
  tabs,
  active,
  onSelect,
  colors,
}: {
  tabs: T[];
  active: T;
  onSelect: (t: T) => void;
  colors: typeof Colors.light;
}) {
  return (
    <View style={[subTabStyles.bar, { borderBottomColor: colors.border }]}>
      {tabs.map((t) => (
        <TouchableOpacity
          key={t}
          onPress={() => onSelect(t)}
          style={[
            subTabStyles.tab,
            active === t && { borderBottomColor: colors.tint, borderBottomWidth: 2 },
          ]}
        >
          <Text
            style={[
              subTabStyles.label,
              { color: active === t ? colors.tint : colors.textMuted },
            ]}
          >
            {t}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const subTabStyles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: -StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});

// ── Metric card ─────────────────────────────────────────────────────────────
function MetricCard({
  icon,
  label,
  value,
  unit,
  color,
  colors,
}: {
  icon: FeatherName;
  label: string;
  value: string;
  unit?: string;
  color: string;
  colors: typeof Colors.light;
}) {
  return (
    <View
      style={[
        metricStyles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={[metricStyles.iconWrap, { backgroundColor: color + "1A" }]}>
        <Feather name={icon} size={16} color={color} />
      </View>
      <Text style={[metricStyles.value, { color: colors.text }]}>
        {value}
        {unit && <Text style={[metricStyles.unit, { color: colors.textMuted }]}> {unit}</Text>}
      </Text>
      <Text style={[metricStyles.label, { color: colors.textMuted }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const metricStyles = StyleSheet.create({
  card: {
    width: "48%",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  value: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  unit: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
});

// ── Quantitativo ─────────────────────────────────────────────────────────────
type Metrics = {
  diasTreinados: number;
  totalCheckins: number;
  pctRefeicoes: number;
  pctSono7h: number;
  postsLinkedIn: number;
  diasLivro: number;
  diasIngles: number;
};

function calcMetrics(checkins: Checkin[]): Metrics {
  const n = checkins.length;
  if (n === 0) {
    return {
      diasTreinados: 0,
      totalCheckins: 0,
      pctRefeicoes: 0,
      pctSono7h: 0,
      postsLinkedIn: 0,
      diasLivro: 0,
      diasIngles: 0,
    };
  }
  let mealsTrue = 0;
  let mealsTotal = 0;
  for (const c of checkins) {
    const meals = [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok];
    for (const m of meals) {
      if (m !== null) {
        mealsTotal++;
        if (m) mealsTrue++;
      }
    }
  }
  return {
    diasTreinados: checkins.filter((c) => c.treinou === true).length,
    totalCheckins: n,
    pctRefeicoes: mealsTotal > 0 ? Math.round((mealsTrue / mealsTotal) * 100) : 0,
    pctSono7h: Math.round((checkins.filter((c) => c.dormiu_7h === true).length / n) * 100),
    postsLinkedIn: checkins.filter((c) => c.postou_linkedin === true).length,
    diasLivro: checkins.filter((c) => c.leu_livro === true).length,
    diasIngles: checkins.filter((c) => c.praticou_ingles === true).length,
  };
}

function QuantitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [period, setPeriod] = useState<Period>("30d");
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (p: Period) => {
    setLoading(true);
    const fromDate = localDateStr(PERIOD_DAYS[p]);
    const { data } = await supabase
      .from("checkins")
      .select("*")
      .gte("data", fromDate)
      .order("data", { ascending: false });
    setMetrics(calcMetrics((data ?? []) as Checkin[]));
    setLoading(false);
  }, []);

  useEffect(() => { load(period); }, [period, load]);

  const m = metrics;

  return (
    <ScrollView
      contentContainerStyle={quantStyles.scroll}
      showsVerticalScrollIndicator={false}
    >
      {/* Period selector */}
      <View style={quantStyles.periodRow}>
        {(["7d", "30d", "3m", "Ano"] as Period[]).map((p) => (
          <TouchableOpacity
            key={p}
            onPress={() => setPeriod(p)}
            style={[
              quantStyles.periodBtn,
              {
                backgroundColor: period === p ? colors.tint : colors.surface,
                borderColor: period === p ? colors.tint : colors.border,
              },
            ]}
          >
            <Text
              style={[
                quantStyles.periodLabel,
                { color: period === p ? "#fff" : colors.textMuted },
              ]}
            >
              {p}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading || !m ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <>
          {m.totalCheckins === 0 ? (
            <View style={quantStyles.empty}>
              <Feather name="bar-chart-2" size={32} color={colors.textMuted} />
              <Text style={[quantStyles.emptyText, { color: colors.textMuted }]}>
                Nenhum check-in nesse período
              </Text>
            </View>
          ) : (
            <>
              <Text style={[quantStyles.periodSub, { color: colors.textMuted }]}>
                {m.totalCheckins} check-in{m.totalCheckins !== 1 ? "s" : ""} registrado{m.totalCheckins !== 1 ? "s" : ""}
              </Text>
              <View style={quantStyles.grid}>
                <MetricCard
                  icon="activity"
                  label="Dias treinados"
                  value={String(m.diasTreinados)}
                  color={colors.tint}
                  colors={colors}
                />
                <MetricCard
                  icon="percent"
                  label="Refeições na dieta"
                  value={String(m.pctRefeicoes)}
                  unit="%"
                  color={colors.success}
                  colors={colors}
                />
                <MetricCard
                  icon="moon"
                  label="Noites com 7h sono"
                  value={String(m.pctSono7h)}
                  unit="%"
                  color="#8B5CF6"
                  colors={colors}
                />
                <MetricCard
                  icon="linkedin"
                  label="Posts no LinkedIn"
                  value={String(m.postsLinkedIn)}
                  color="#0A66C2"
                  colors={colors}
                />
                <MetricCard
                  icon="book-open"
                  label="Dias lendo livro"
                  value={String(m.diasLivro)}
                  color={colors.accent}
                  colors={colors}
                />
                <MetricCard
                  icon="globe"
                  label="Dias praticando inglês"
                  value={String(m.diasIngles)}
                  color="#10B981"
                  colors={colors}
                />
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const quantStyles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32 },
  periodRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
  },
  periodLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  periodSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  empty: {
    alignItems: "center",
    gap: 12,
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});

// ── Qualitativo ──────────────────────────────────────────────────────────────
type FeedEntry = {
  date: string;
  type: "feedback_ia" | "avanco" | "projeto" | "mensal";
  content: string;
  id: string;
};

function QualitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [entries, setEntries] = useState<FeedEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const fromDate = localDateStr(90);
      type CheckinFeedRow = {
        id: string; data: string;
        avancos_trabalho: string | null;
        qual_projeto_avancos: string | null;
        valor_guardado_mes: number | null;
        saldo_total_atual: number | null;
        bf_atual: number | null;
        livros_total_ano: number | null;
        seguidores_linkedin_mes: number | null;
        impressoes_mes: number | null;
      };

      const [reflexoesRes, checkinsRes] = await Promise.all([
        supabase
          .from("reflexoes")
          .select("*")
          .eq("tipo", "feedback_ia")
          .gte("data", fromDate)
          .order("data", { ascending: false })
          .limit(50),
        supabase
          .from("checkins")
          .select("id, data, avancos_trabalho, qual_projeto_avancos, valor_guardado_mes, saldo_total_atual, bf_atual, livros_total_ano, seguidores_linkedin_mes, impressoes_mes")
          .gte("data", fromDate)
          .order("data", { ascending: false })
          .limit(80),
      ]);

      const feed: FeedEntry[] = [];

      for (const r of (reflexoesRes.data ?? []) as Reflexao[]) {
        const respostas = r.respostas as Record<string, string>;
        const content = respostas?.feedback ?? JSON.stringify(r.respostas);
        if (content) {
          feed.push({ id: `r-${r.id}`, date: r.data, type: "feedback_ia", content });
        }
      }

      for (const c of (checkinsRes.data ?? []) as CheckinFeedRow[]) {
        const isMonthly =
          c.data.endsWith("-01") &&
          (c.valor_guardado_mes != null || c.saldo_total_atual != null || c.bf_atual != null ||
           c.livros_total_ano != null || c.seguidores_linkedin_mes != null || c.impressoes_mes != null ||
           c.qual_projeto_avancos != null);

        if (isMonthly) {
          const parts: string[] = [];
          if (c.valor_guardado_mes != null) parts.push(`💰 Guardado no mês: R$ ${c.valor_guardado_mes.toLocaleString("pt-BR")}`);
          if (c.saldo_total_atual != null)   parts.push(`🏦 Saldo total: R$ ${c.saldo_total_atual.toLocaleString("pt-BR")}`);
          if (c.bf_atual != null)            parts.push(`💪 Gordura corporal: ${c.bf_atual}%`);
          if (c.livros_total_ano != null)     parts.push(`📚 Livros no ano: ${c.livros_total_ano}`);
          if (c.seguidores_linkedin_mes != null) parts.push(`👥 Seguidores LinkedIn: ${c.seguidores_linkedin_mes.toLocaleString("pt-BR")}`);
          if (c.impressoes_mes != null)       parts.push(`📊 Impressões LinkedIn: ${c.impressoes_mes.toLocaleString("pt-BR")}`);
          if (c.qual_projeto_avancos)         parts.push(`🚀 Projeto: ${c.qual_projeto_avancos}`);
          if (parts.length > 0) {
            feed.push({ id: `m-${c.id}`, date: c.data, type: "mensal", content: parts.join("\n") });
          }
        } else {
          if (c.avancos_trabalho) {
            feed.push({ id: `a-${c.id}`, date: c.data, type: "avanco", content: c.avancos_trabalho });
          }
          if (c.qual_projeto_avancos) {
            feed.push({ id: `p-${c.id}`, date: c.data, type: "projeto", content: c.qual_projeto_avancos });
          }
        }
      }

      feed.sort((a, b) => b.date.localeCompare(a.date));
      setEntries(feed);
      setLoading(false);
    };
    load();
  }, []);

  const ENTRY_ICONS: Record<FeedEntry["type"], { icon: FeatherName; color: string; label: string }> = {
    feedback_ia: { icon: "cpu", color: colors.tint, label: "Mentor Bússola" },
    avanco: { icon: "briefcase", color: "#10B981", label: "Avanço do dia" },
    projeto: { icon: "layers", color: colors.accent, label: "Projeto" },
    mensal: { icon: "calendar", color: "#8B5CF6", label: "Check-in mensal" },
  };

  if (loading) {
    return <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />;
  }

  if (entries.length === 0) {
    return (
      <View style={qualStyles.empty}>
        <Feather name="book" size={32} color={colors.textMuted} />
        <Text style={[qualStyles.emptyTitle, { color: colors.textMuted }]}>
          Nenhuma entrada ainda
        </Text>
        <Text style={[qualStyles.emptyDesc, { color: colors.textMuted }]}>
          Salve check-ins e converse com o Mentor para ver o diário aqui.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={entries}
      keyExtractor={(e) => e.id}
      contentContainerStyle={qualStyles.list}
      showsVerticalScrollIndicator={false}
      renderItem={({ item: e }) => {
        const meta = ENTRY_ICONS[e.type];
        return (
          <View
            style={[
              qualStyles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={qualStyles.cardHeader}>
              <View style={[qualStyles.iconWrap, { backgroundColor: meta.color + "1A" }]}>
                <Feather name={meta.icon} size={13} color={meta.color} />
              </View>
              <Text style={[qualStyles.metaLabel, { color: meta.color }]}>{meta.label}</Text>
              <Text style={[qualStyles.date, { color: colors.textMuted }]}>
                {formatDisplayDate(e.date)}
              </Text>
            </View>
            <Text style={[qualStyles.content, { color: colors.text }]}>{e.content}</Text>
          </View>
        );
      }}
    />
  );
}

const qualStyles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 32, gap: 10 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  emptyDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  metaLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
  },
  date: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  content: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
});

// ── Screen ───────────────────────────────────────────────────────────────────
export default function HistoricoScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SubTab>("Quantitativo");
  const isWeb = require("react-native").Platform.OS === "web";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: isWeb ? 64 : insets.top + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.title, { color: colors.text }]}>Histórico</Text>
      </View>
      <SubTabBar
        tabs={["Quantitativo", "Qualitativo"] as SubTab[]}
        active={activeTab}
        onSelect={setActiveTab}
        colors={colors}
      />
      <View style={styles.content}>
        {activeTab === "Quantitativo" ? (
          <QuantitativoTab colors={colors} />
        ) : (
          <QualitativoTab colors={colors} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  content: { flex: 1 },
});
