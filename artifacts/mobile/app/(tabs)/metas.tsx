import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { supabase } from "@/lib/supabase";
import type { Checkin, Meta, Milestone } from "@/lib/supabase";

type MetaTab = "Resumo" | "Fitness" | "Trabalho" | "Outras";

function localDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── Sub-tab bar ──────────────────────────────────────────────────────────────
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
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: -StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});

// ── Progress bar ─────────────────────────────────────────────────────────────
function ProgressBar({
  pct,
  color,
  colors,
}: {
  pct: number;
  color: string;
  colors: typeof Colors.light;
}) {
  const clamped = Math.min(Math.max(pct, 0), 1);
  return (
    <View style={[pbStyles.track, { backgroundColor: colors.surfaceSecondary }]}>
      <View
        style={[
          pbStyles.fill,
          { width: `${Math.round(clamped * 100)}%` as `${number}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

const pbStyles = StyleSheet.create({
  track: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 3,
  },
});

// ── Status helpers ────────────────────────────────────────────────────────────
function getStatus(meta: Meta): "em_dia" | "atencao" | "pendente" {
  if (meta.valor_alvo == null || meta.valor_atual == null) return "pendente";
  const pct = meta.valor_atual / meta.valor_alvo;
  if (pct >= 0.8) return "em_dia";
  if (pct >= 0.5) return "atencao";
  return "pendente";
}

const STATUS_CONFIG = {
  em_dia: { label: "Em dia", color: "#22C55E" },
  atencao: { label: "Atenção", color: "#F59E0B" },
  pendente: { label: "Pendente", color: "#EF4444" },
};

// ── Resumo tab ────────────────────────────────────────────────────────────────
function ResumoTab({
  metas,
  colors,
}: {
  metas: Meta[];
  colors: typeof Colors.light;
}) {
  const groups: Record<"em_dia" | "atencao" | "pendente", Meta[]> = {
    em_dia: [],
    atencao: [],
    pendente: [],
  };
  for (const m of metas) {
    groups[getStatus(m)].push(m);
  }

  if (metas.length === 0) {
    return (
      <View style={commonStyles.empty}>
        <Feather name="target" size={32} color={colors.textMuted} />
        <Text style={[commonStyles.emptyTitle, { color: colors.textMuted }]}>
          Nenhuma meta cadastrada
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={commonStyles.scroll} showsVerticalScrollIndicator={false}>
      {(["em_dia", "atencao", "pendente"] as const).map((status) => {
        const group = groups[status];
        if (group.length === 0) return null;
        const cfg = STATUS_CONFIG[status];
        return (
          <View key={status} style={{ gap: 8 }}>
            <View style={resumoStyles.groupHeader}>
              <View style={[resumoStyles.dot, { backgroundColor: cfg.color }]} />
              <Text style={[resumoStyles.groupLabel, { color: cfg.color }]}>
                {cfg.label}
              </Text>
            </View>
            {group.map((m) => {
              const pct =
                m.valor_alvo && m.valor_atual != null
                  ? m.valor_atual / m.valor_alvo
                  : 0;
              return (
                <View
                  key={m.id}
                  style={[
                    resumoStyles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={resumoStyles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[resumoStyles.cardArea, { color: colors.textMuted }]}>
                        {m.area?.toUpperCase()}
                      </Text>
                      <Text style={[resumoStyles.cardTitle, { color: colors.text }]}>
                        {m.titulo}
                      </Text>
                    </View>
                    {m.valor_alvo != null && m.valor_atual != null && (
                      <Text style={[resumoStyles.cardValue, { color: cfg.color }]}>
                        {m.valor_atual}
                        <Text style={{ color: colors.textMuted }}>/{m.valor_alvo}</Text>
                        {m.unidade ? ` ${m.unidade}` : ""}
                      </Text>
                    )}
                  </View>
                  {m.valor_alvo != null && (
                    <ProgressBar pct={pct} color={cfg.color} colors={colors} />
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
  );
}

const resumoStyles = StyleSheet.create({
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  groupLabel: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  cardArea: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  cardValue: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
});

// ── Fitness tab ────────────────────────────────────────────────────────────────
type FitnessStats = {
  treinos: number;
  pctRefeicoes: number;
  sono7h: number;
  total: number;
};

function FitnessTab({ colors }: { colors: typeof Colors.light }) {
  const [stats, setStats] = useState<FitnessStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("checkins")
        .select("treinou, dormiu_7h, pre_treino_dieta, cafe_dieta, almoco_dieta, lanche_dieta, janta_dieta")
        .gte("data", localDateStr(7));
      const checkins = (data ?? []) as Pick<Checkin, "treinou" | "dormiu_7h" | "pre_treino_dieta" | "cafe_dieta" | "almoco_dieta" | "lanche_dieta" | "janta_dieta">[];
      let mealsTrue = 0;
      let mealsTotal = 0;
      for (const c of checkins) {
        const meals = [c.pre_treino_dieta, c.cafe_dieta, c.almoco_dieta, c.lanche_dieta, c.janta_dieta];
        for (const m of meals) {
          if (m !== null) { mealsTotal++; if (m) mealsTrue++; }
        }
      }
      setStats({
        treinos: checkins.filter((c) => c.treinou).length,
        pctRefeicoes: mealsTotal > 0 ? Math.round((mealsTrue / mealsTotal) * 100) : 0,
        sono7h: checkins.filter((c) => c.dormiu_7h).length,
        total: checkins.length,
      });
      setLoading(false);
    };
    load();
  }, []);

  if (loading || !stats) return <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />;

  const fitnessItems = [
    {
      label: "Treinos essa semana",
      value: stats.treinos,
      target: 6,
      unit: "dias",
      color: colors.tint,
    },
    {
      label: "Refeições na dieta",
      value: stats.pctRefeicoes,
      target: 80,
      unit: "%",
      color: colors.success,
    },
    {
      label: "Noites com 7h sono",
      value: stats.sono7h,
      target: 7,
      unit: "dias",
      color: "#8B5CF6",
    },
  ];

  return (
    <ScrollView contentContainerStyle={commonStyles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={[commonStyles.sectionTitle, { color: colors.textMuted }]}>
        ÚLTIMOS 7 DIAS
      </Text>
      {fitnessItems.map((item) => {
        const pct = item.value / item.target;
        return (
          <View
            key={item.label}
            style={[
              fitnessStyles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={fitnessStyles.row}>
              <Text style={[fitnessStyles.label, { color: colors.text }]}>{item.label}</Text>
              <Text style={[fitnessStyles.value, { color: item.color }]}>
                {item.value}
                <Text style={[fitnessStyles.target, { color: colors.textMuted }]}>
                  /{item.target} {item.unit}
                </Text>
              </Text>
            </View>
            <ProgressBar pct={pct} color={item.color} colors={colors} />
          </View>
        );
      })}
    </ScrollView>
  );
}

const fitnessStyles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  value: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  target: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
});

// ── Trabalho tab ────────────────────────────────────────────────────────────────
function TrabalhoTab({
  milestones,
  onToggleMilestone,
  colors,
}: {
  milestones: Milestone[];
  onToggleMilestone: (id: string, concluido: boolean) => void;
  colors: typeof Colors.light;
}) {
  const [energyAvg, setEnergyAvg] = useState<number | null>(null);
  const [energyLoading, setEnergyLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("checkins")
        .select("energia_trabalho")
        .gte("data", localDateStr(7))
        .not("energia_trabalho", "is", null);
      const vals = (data ?? []).map((c: { energia_trabalho: number }) => c.energia_trabalho).filter(Boolean);
      setEnergyAvg(vals.length > 0 ? Math.round((vals.reduce((a: number, b: number) => a + b, 0) / vals.length) * 10) / 10 : null);
      setEnergyLoading(false);
    };
    load();
  }, []);

  const trabMilestones = milestones;

  const energyColor = energyAvg == null ? colors.textMuted : energyAvg >= 7 ? colors.success : energyAvg >= 5 ? colors.accent : colors.danger;

  return (
    <ScrollView contentContainerStyle={commonStyles.scroll} showsVerticalScrollIndicator={false}>
      {/* Energy trend */}
      <Text style={[commonStyles.sectionTitle, { color: colors.textMuted }]}>
        ENERGIA MÉDIA (7 DIAS)
      </Text>
      <View style={[trabStyles.energyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {energyLoading ? (
          <ActivityIndicator color={colors.tint} />
        ) : energyAvg == null ? (
          <Text style={[trabStyles.noData, { color: colors.textMuted }]}>Sem dados suficientes</Text>
        ) : (
          <View style={trabStyles.energyRow}>
            <Feather name="zap" size={20} color={energyColor} />
            <Text style={[trabStyles.energyValue, { color: energyColor }]}>{energyAvg}</Text>
            <Text style={[trabStyles.energyLabel, { color: colors.textMuted }]}>/10 — média dos últimos 7 dias</Text>
          </View>
        )}
        <ProgressBar pct={energyAvg != null ? energyAvg / 10 : 0} color={energyColor} colors={colors} />
      </View>

      {/* Milestones */}
      {trabMilestones.length > 0 && (
        <>
          <Text style={[commonStyles.sectionTitle, { color: colors.textMuted, marginTop: 20 }]}>
            MARCOS
          </Text>
          {trabMilestones.map((ms) => (
            <TouchableOpacity
              key={ms.id}
              onPress={() => onToggleMilestone(ms.id, !ms.concluido)}
              style={[
                trabStyles.msCard,
                { backgroundColor: colors.surface, borderColor: ms.concluido ? colors.success : colors.border },
              ]}
            >
              <View
                style={[
                  trabStyles.msCheck,
                  ms.concluido
                    ? { backgroundColor: colors.success, borderColor: colors.success }
                    : { borderColor: colors.border },
                ]}
              >
                {ms.concluido && <Feather name="check" size={12} color="#fff" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    trabStyles.msTitle,
                    { color: ms.concluido ? colors.textMuted : colors.text },
                    ms.concluido && { textDecorationLine: "line-through" },
                  ]}
                >
                  {ms.titulo}
                </Text>
                {ms.prazo && (
                  <Text style={[trabStyles.msPrazo, { color: colors.textMuted }]}>
                    Prazo: {ms.prazo}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const trabStyles = StyleSheet.create({
  energyCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
    marginBottom: 8,
  },
  energyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  energyValue: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
  },
  energyLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    flex: 1,
  },
  noData: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  msCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 12,
    marginBottom: 8,
  },
  msCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  msTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  msPrazo: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
});

// ── Outras tab ────────────────────────────────────────────────────────────────
function OutrasTab({
  metas,
  milestones,
  onToggleMilestone,
  colors,
}: {
  metas: Meta[];
  milestones: Milestone[];
  onToggleMilestone: (id: string, concluido: boolean) => void;
  colors: typeof Colors.light;
}) {
  const [weekStats, setWeekStats] = useState<{ ingles: number; linkedin: number } | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("checkins")
        .select("praticou_ingles, post_linkedin")
        .gte("data", localDateStr(7));
      const checkins = (data ?? []) as Pick<Checkin, "praticou_ingles" | "post_linkedin">[];
      setWeekStats({
        ingles: checkins.filter((c) => c.praticou_ingles).length,
        linkedin: checkins.filter((c) => c.post_linkedin).length,
      });
    };
    load();
  }, []);

  const finMeta = metas.find((m) => m.area?.toLowerCase().includes("financeiro") || m.area?.toLowerCase().includes("finance"));
  const saudeMilestones = milestones.filter((ms) => {
    const linked = metas.find((m) => m.id === ms.meta_id);
    return linked?.area?.toLowerCase().includes("saude") || linked?.area?.toLowerCase().includes("saúde");
  });

  return (
    <ScrollView contentContainerStyle={commonStyles.scroll} showsVerticalScrollIndicator={false}>
      {/* Financeiro */}
      <Text style={[commonStyles.sectionTitle, { color: colors.textMuted }]}>FINANCEIRO</Text>
      {finMeta ? (
        <View style={[outrasStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={outrasStyles.cardRow}>
            <Text style={[outrasStyles.cardLabel, { color: colors.text }]}>{finMeta.titulo}</Text>
            {finMeta.valor_alvo != null && finMeta.valor_atual != null && (
              <Text style={[outrasStyles.cardValue, { color: colors.tint }]}>
                {finMeta.valor_atual?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                {" / "}
                {finMeta.valor_alvo?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              </Text>
            )}
          </View>
          {finMeta.valor_alvo != null && finMeta.valor_atual != null && (
            <ProgressBar
              pct={finMeta.valor_atual / finMeta.valor_alvo}
              color={colors.success}
              colors={colors}
            />
          )}
        </View>
      ) : (
        <Text style={[outrasStyles.noData, { color: colors.textMuted }]}>
          Nenhuma meta financeira cadastrada
        </Text>
      )}

      {/* Inglês */}
      <Text style={[commonStyles.sectionTitle, { color: colors.textMuted, marginTop: 20 }]}>
        INGLÊS — ESSA SEMANA
      </Text>
      <View style={[outrasStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={outrasStyles.cardRow}>
          <Text style={[outrasStyles.cardLabel, { color: colors.text }]}>Dias praticando</Text>
          <Text style={[outrasStyles.cardValue, { color: colors.tint }]}>
            {weekStats?.ingles ?? "—"}<Text style={{ color: colors.textMuted }}>/7 dias</Text>
          </Text>
        </View>
        <ProgressBar pct={(weekStats?.ingles ?? 0) / 7} color="#10B981" colors={colors} />
      </View>

      {/* LinkedIn */}
      <Text style={[commonStyles.sectionTitle, { color: colors.textMuted, marginTop: 20 }]}>
        MARCA PESSOAL — ESSA SEMANA
      </Text>
      <View style={[outrasStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={outrasStyles.cardRow}>
          <Text style={[outrasStyles.cardLabel, { color: colors.text }]}>Posts no LinkedIn</Text>
          <Text style={[outrasStyles.cardValue, { color: "#0A66C2" }]}>
            {weekStats?.linkedin ?? "—"}<Text style={{ color: colors.textMuted }}>/7 dias</Text>
          </Text>
        </View>
        <ProgressBar pct={(weekStats?.linkedin ?? 0) / 7} color="#0A66C2" colors={colors} />
      </View>

      {/* Saúde milestones */}
      {saudeMilestones.length > 0 && (
        <>
          <Text style={[commonStyles.sectionTitle, { color: colors.textMuted, marginTop: 20 }]}>
            SAÚDE — MARCOS
          </Text>
          {saudeMilestones.map((ms) => (
            <TouchableOpacity
              key={ms.id}
              onPress={() => onToggleMilestone(ms.id, !ms.concluido)}
              style={[
                outrasStyles.msCard,
                { backgroundColor: colors.surface, borderColor: ms.concluido ? colors.success : colors.border },
              ]}
            >
              <View
                style={[
                  outrasStyles.msCheck,
                  ms.concluido
                    ? { backgroundColor: colors.success, borderColor: colors.success }
                    : { borderColor: colors.border },
                ]}
              >
                {ms.concluido && <Feather name="check" size={12} color="#fff" />}
              </View>
              <Text
                style={[
                  outrasStyles.msTitle,
                  { color: ms.concluido ? colors.textMuted : colors.text },
                  ms.concluido && { textDecorationLine: "line-through" },
                ]}
              >
                {ms.titulo}
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const outrasStyles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
    marginBottom: 8,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  cardValue: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  noData: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 8,
  },
  msCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 12,
    marginBottom: 8,
  },
  msCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  msTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
});

// ── Common styles ────────────────────────────────────────────────────────────
const commonStyles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 0 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.8,
    marginBottom: 8,
  },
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
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function MetasScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<MetaTab>("Resumo");
  const [metas, setMetas] = useState<Meta[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const isWeb = Platform.OS === "web";

  const load = useCallback(async () => {
    setLoading(true);
    const [metasRes, msRes] = await Promise.all([
      supabase.from("metas").select("*").order("area"),
      supabase.from("milestones").select("*").order("prazo"),
    ]);
    setMetas((metasRes.data ?? []) as Meta[]);
    setMilestones((msRes.data ?? []) as Milestone[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggleMilestone = async (id: string, concluido: boolean) => {
    setMilestones((prev) =>
      prev.map((ms) => (ms.id === id ? { ...ms, concluido } : ms))
    );
    await supabase
      .from("milestones")
      .update({ concluido })
      .eq("id", id);
  };

  const trabMilestones = milestones.filter((ms) => {
    const meta = metas.find((m) => m.id === ms.meta_id);
    return meta?.area?.toLowerCase().includes("trabalho");
  });

  return (
    <View style={[screenStyles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          screenStyles.header,
          {
            paddingTop: isWeb ? 64 : insets.top + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text style={[screenStyles.title, { color: colors.text }]}>Metas</Text>
      </View>

      <SubTabBar
        tabs={["Resumo", "Fitness", "Trabalho", "Outras"] as MetaTab[]}
        active={activeTab}
        onSelect={setActiveTab}
        colors={colors}
      />

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <View style={screenStyles.content}>
          {activeTab === "Resumo" && <ResumoTab metas={metas} colors={colors} />}
          {activeTab === "Fitness" && <FitnessTab colors={colors} />}
          {activeTab === "Trabalho" && (
            <TrabalhoTab
              milestones={trabMilestones}
              onToggleMilestone={handleToggleMilestone}
              colors={colors}
            />
          )}
          {activeTab === "Outras" && (
            <OutrasTab
              metas={metas}
              milestones={milestones}
              onToggleMilestone={handleToggleMilestone}
              colors={colors}
            />
          )}
        </View>
      )}
    </View>
  );
}

const screenStyles = StyleSheet.create({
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
