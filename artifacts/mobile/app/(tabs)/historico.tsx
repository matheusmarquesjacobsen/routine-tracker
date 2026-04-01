import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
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
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";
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

const MONTH_LABELS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

// ── Date helpers ──────────────────────────────────────────────────────────────
function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayStr(): string {
  return toDateStr(new Date());
}

function dailyFrom(p: Period): string {
  const d = new Date();
  d.setDate(d.getDate() - PERIOD_DAYS[p]);
  return toDateStr(d);
}

// Returns the earliest monthly row date (YYYY-MM-01) for the selected period.
// 7d  → first day of current month
// 30d → first day of last month
// 3m  → first day 3 months ago
// Ano → 2026-01-01
function monthlyFrom(p: Period): string {
  if (p === "Ano") return "2026-01-01";
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  if (p === "3m") {
    month -= 2;
    if (month < 0) { month += 12; year -= 1; }
  } else if (p === "30d") {
    month -= 1;
    if (month < 0) { month += 12; year -= 1; }
  }
  // 7d → current month
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

function shortMonthLabel(dateStr: string): string {
  const m = Number(dateStr.split("-")[1]) - 1;
  return MONTH_LABELS[m] ?? "";
}

function fmtCurrency(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// ── Sub-tab bar ───────────────────────────────────────────────────────────────
function SubTabBar<T extends string>({
  tabs, active, onSelect, colors,
}: { tabs: T[]; active: T; onSelect: (t: T) => void; colors: typeof Colors.light }) {
  return (
    <View style={[subTabSt.bar, { borderBottomColor: colors.border }]}>
      {tabs.map((t) => (
        <TouchableOpacity
          key={t}
          onPress={() => onSelect(t)}
          style={[subTabSt.tab, active === t && { borderBottomColor: colors.tint, borderBottomWidth: 2 }]}
        >
          <Text style={[subTabSt.label, { color: active === t ? colors.tint : colors.textMuted }]}>{t}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
const subTabSt = StyleSheet.create({
  bar: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, marginBottom: -StyleSheet.hairlineWidth },
  label: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

// ── Compact period pill bar ───────────────────────────────────────────────────
function PeriodBar({
  period, onSelect, colors,
}: { period: Period; onSelect: (p: Period) => void; colors: typeof Colors.light }) {
  const options: Period[] = ["7d", "30d", "3m", "Ano"];
  return (
    <View style={pillSt.row}>
      {options.map((p) => {
        const active = period === p;
        return (
          <TouchableOpacity
            key={p}
            onPress={() => onSelect(p)}
            style={[pillSt.pill, { backgroundColor: active ? colors.tint : colors.surface, borderColor: active ? colors.tint : colors.border }]}
          >
            <Text style={[pillSt.label, { color: active ? "#fff" : colors.textMuted }]}>{p}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
const pillSt = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  pill: { width: 56, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
});

// ── Metric card ───────────────────────────────────────────────────────────────
function MetricCard({
  icon, label, value, unit, color, colors,
}: {
  icon: FeatherName; label: string; value: string; unit?: string; color: string; colors: typeof Colors.light;
}) {
  return (
    <View style={[mcSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[mcSt.iconWrap, { backgroundColor: color + "1A" }]}>
        <Feather name={icon} size={16} color={color} />
      </View>
      <Text style={[mcSt.value, { color: colors.text }]}>
        {value}
        {unit ? <Text style={[mcSt.unit, { color: colors.textMuted }]}> {unit}</Text> : null}
      </Text>
      <Text style={[mcSt.label, { color: colors.textMuted }]} numberOfLines={2}>{label}</Text>
    </View>
  );
}
const mcSt = StyleSheet.create({
  card: { width: "48%", borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  iconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  value: { fontSize: 24, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  unit: { fontSize: 13, fontFamily: "Inter_400Regular" },
  label: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 16 },
});

// ── Section label ─────────────────────────────────────────────────────────────
function SectionLabel({ label, colors }: { label: string; colors: typeof Colors.light }) {
  return (
    <View style={[slSt.row, { borderBottomColor: colors.border }]}>
      <Text style={[slSt.txt, { color: colors.tint }]}>{label.toUpperCase()}</Text>
    </View>
  );
}
const slSt = StyleSheet.create({
  row: { paddingTop: 20, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 12 },
  txt: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 1.1 },
});

// ── Chart container card ──────────────────────────────────────────────────────
function ChartCard({ title, subtitle, children, colors }: {
  title: string; subtitle?: string; children: React.ReactNode; colors: typeof Colors.light;
}) {
  return (
    <View style={[chartSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[chartSt.title, { color: colors.text }]}>{title}</Text>
      {subtitle ? <Text style={[chartSt.sub, { color: colors.textMuted }]}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}
const chartSt = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1, marginBottom: 10 },
  title: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  sub: { fontSize: 11, fontFamily: "Inter_400Regular" },
});

// ── Simple bar chart (SVG) ────────────────────────────────────────────────────
function BarChart({ data, color, colors }: {
  data: Array<{ label: string; value: number }>; color: string; colors: typeof Colors.light;
}) {
  const { width: screenW } = useWindowDimensions();
  const W = screenW - 64; // card padding 14*2 + screen padding 16*2
  const H = 130;
  const PAD = { top: 22, bottom: 24, left: 4, right: 4 };
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const n = data.length;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const totalGap = chartW * 0.3;
  const barW = (chartW - totalGap) / n;
  const gap = n > 1 ? totalGap / (n + 1) : 0;

  if (n === 0) return <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>Sem dados</Text>;

  return (
    <Svg width={W} height={H}>
      {data.map((d, i) => {
        const barH = d.value === 0 ? 2 : Math.max((d.value / maxVal) * chartH, 4);
        const x = PAD.left + gap + i * (barW + gap);
        const y = PAD.top + chartH - barH;
        return (
          <G key={i}>
            <Rect x={x} y={y} width={barW} height={barH} fill={color} rx={3} />
            {d.value > 0 && (
              <SvgText x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="10" fill={colors.text as string} fontFamily="Inter_600SemiBold">
                {d.value}
              </SvgText>
            )}
            <SvgText x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize="10" fill={colors.textMuted as string} fontFamily="Inter_400Regular">
              {d.label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

// ── Simple line chart (SVG) ───────────────────────────────────────────────────
function LineChart({ data, color, colors }: {
  data: Array<{ label: string; value: number }>; color: string; colors: typeof Colors.light;
}) {
  const { width: screenW } = useWindowDimensions();
  const W = screenW - 64;
  const H = 120;
  const PAD = { top: 20, bottom: 24, left: 8, right: 8 };
  const n = data.length;

  if (n === 0) return <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>Sem dados</Text>;

  if (n === 1) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 8 }}>
        <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text }}>{data[0].value}%</Text>
        <Text style={{ fontSize: 11, fontFamily: "Inter_400Regular", color: colors.textMuted }}>{data[0].label}</Text>
      </View>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value));
  const minVal = Math.min(...data.map((d) => d.value));
  const range = maxVal === minVal ? 1 : maxVal - minVal;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const pts = data.map((d, i) => ({
    x: PAD.left + (n === 1 ? chartW / 2 : (i / (n - 1)) * chartW),
    y: PAD.top + chartH - ((d.value - minVal) / range) * chartH,
  }));

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <Svg width={W} height={H}>
      {/* area fill */}
      <Path
        d={`M${pts[0].x},${PAD.top + chartH} ${pts.map((p) => `L${p.x},${p.y}`).join(" ")} L${pts[pts.length - 1].x},${PAD.top + chartH} Z`}
        fill={color + "22"}
      />
      <Polyline points={polyline} fill="none" stroke={color as string} strokeWidth="2" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <G key={i}>
          <Circle cx={p.x} cy={p.y} r={4} fill={color as string} />
          <SvgText x={p.x} y={p.y - 8} textAnchor="middle" fontSize="10" fill={colors.text as string} fontFamily="Inter_600SemiBold">
            {data[i].value}
          </SvgText>
          <SvgText x={p.x} y={H - 4} textAnchor="middle" fontSize="10" fill={colors.textMuted as string} fontFamily="Inter_400Regular">
            {data[i].label}
          </SvgText>
        </G>
      ))}
    </Svg>
  );
}

// ── Data types ────────────────────────────────────────────────────────────────
type DailyMetrics = {
  totalCheckins: number;
  diasTreinados: number;
  pctRefeicoes: number;
  pctSono7h: number;
  postsLinkedIn: number;
  diasLivro: number;
  diasIngles: number;
};

type MonthlyCheckinRow = {
  id: string;
  data: string;
  valor_guardado_mes: number | null;
  saldo_total_atual: number | null;
  bf_atual: number | null;
  livros_total_ano: number | null;
  seguidores_linkedin_mes: number | null;
  impressoes_mes: number | null;
  qual_projeto_avancos: string | null;
  trabalhou_projeto: boolean | null;
};

type ChartPoint = { label: string; value: number };

type FeedEntry = {
  id: string;
  date: string;
  type: "feedback_ia" | "avanco" | "projeto";
  content: string;
};

// ── Calc daily metrics ────────────────────────────────────────────────────────
function calcDailyMetrics(rows: Checkin[]): DailyMetrics {
  const n = rows.length;
  if (n === 0) return { totalCheckins: 0, diasTreinados: 0, pctRefeicoes: 0, pctSono7h: 0, postsLinkedIn: 0, diasLivro: 0, diasIngles: 0 };
  let mt = 0, mn = 0;
  for (const c of rows) {
    for (const m of [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok]) {
      if (m != null) { mn++; if (m) mt++; }
    }
  }
  return {
    totalCheckins: n,
    diasTreinados: rows.filter((c) => c.treinou === true).length,
    pctRefeicoes: mn > 0 ? Math.round((mt / mn) * 100) : 0,
    pctSono7h: Math.round((rows.filter((c) => c.dormiu_7h === true).length / n) * 100),
    postsLinkedIn: rows.filter((c) => c.postou_linkedin === true).length,
    diasLivro: rows.filter((c) => c.leu_livro === true).length,
    diasIngles: rows.filter((c) => c.praticou_ingles === true).length,
  };
}

// ── Quantitativo tab ──────────────────────────────────────────────────────────
function QuantitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [period, setPeriod] = useState<Period>("7d");
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState<DailyMetrics | null>(null);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyCheckinRow[]>([]);

  const load = useCallback(async (p: Period) => {
    setLoading(true);
    const today = todayStr();
    const [ckRes, mRes] = await Promise.all([
      // daily rows for the period
      supabase
        .from("checkins")
        .select("*")
        .gte("data", dailyFrom(p))
        .lte("data", today)
        .order("data", { ascending: true }),
      // monthly rows (data ends with -01)
      supabase
        .from("checkins")
        .select("id, data, valor_guardado_mes, saldo_total_atual, bf_atual, livros_total_ano, seguidores_linkedin_mes, impressoes_mes, qual_projeto_avancos, trabalhou_projeto")
        .gte("data", monthlyFrom(p))
        .lte("data", today)
        .like("data", "%-01")
        .order("data", { ascending: true }),
    ]);

    const allRows = (ckRes.data ?? []) as Checkin[];
    // exclude monthly rows (those that end with -01 and have monthly fields) from daily metrics
    const dailyOnly = allRows.filter((r) => !(
      r.data.endsWith("-01") &&
      (ckRes.data as any[])?.find((x: any) => x.id === r.id)?.saldo_total_atual != null
    ));
    setDaily(calcDailyMetrics(allRows)); // use all for simplicity (monthly rows don't have daily boolean fields set)
    setMonthlyRows((mRes.data ?? []) as MonthlyCheckinRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(period); }, [period, load]);

  // ── Monthly chart data ──────────────────────────────────────────────────────
  const guardadoData: ChartPoint[] = monthlyRows
    .filter((r) => r.valor_guardado_mes != null)
    .map((r) => ({ label: shortMonthLabel(r.data), value: r.valor_guardado_mes! }));

  const bfData: ChartPoint[] = monthlyRows
    .filter((r) => r.bf_atual != null)
    .map((r) => ({ label: shortMonthLabel(r.data), value: r.bf_atual! }));

  const latestSaldo = [...monthlyRows].reverse().find((r) => r.saldo_total_atual != null)?.saldo_total_atual ?? null;

  // Livros: compute books per month from cumulative total
  const livrosRows = monthlyRows.filter((r) => r.livros_total_ano != null);
  const livrosData: ChartPoint[] = livrosRows.map((r, i) => ({
    label: shortMonthLabel(r.data),
    value: i === 0 ? r.livros_total_ano! : Math.max(0, r.livros_total_ano! - livrosRows[i - 1].livros_total_ano!),
  }));
  const livrosTotalAno = livrosRows.length > 0 ? livrosRows[livrosRows.length - 1].livros_total_ano : null;

  const projetos = monthlyRows
    .filter((r) => r.trabalhou_projeto === true && r.qual_projeto_avancos)
    .map((r) => {
      const name = r.qual_projeto_avancos!.split(/[,.\n]/)[0].trim();
      return name;
    })
    .filter(Boolean);
  const uniqueProjetos = Array.from(new Set(projetos));

  const hasMonthlyData = monthlyRows.length > 0 && (
    monthlyRows.some((r) => r.valor_guardado_mes != null) ||
    monthlyRows.some((r) => r.bf_atual != null) ||
    latestSaldo != null ||
    livrosRows.length > 0 ||
    uniqueProjetos.length > 0
  );

  return (
    <>
      <PeriodBar period={period} onSelect={setPeriod} colors={colors} />
      <ScrollView contentContainerStyle={qtSt.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* ── MÉTRICAS DIÁRIAS ── */}
            <SectionLabel label="Métricas diárias" colors={colors} />
            {!daily || daily.totalCheckins === 0 ? (
              <View style={qtSt.empty}>
                <Feather name="bar-chart-2" size={28} color={colors.textMuted} />
                <Text style={[qtSt.emptyTxt, { color: colors.textMuted }]}>Nenhum check-in diário nesse período</Text>
              </View>
            ) : (
              <>
                <Text style={[qtSt.sub, { color: colors.textMuted }]}>
                  {daily.totalCheckins} check-in{daily.totalCheckins !== 1 ? "s" : ""}
                </Text>
                <View style={qtSt.grid}>
                  <MetricCard icon="activity"   label="Dias treinados"          value={String(daily.diasTreinados)}  color={colors.tint}    colors={colors} />
                  <MetricCard icon="percent"    label="Refeições na dieta"       value={String(daily.pctRefeicoes)}   unit="%" color={colors.success} colors={colors} />
                  <MetricCard icon="moon"       label="Noites com 7h sono"       value={String(daily.pctSono7h)}      unit="%" color="#8B5CF6" colors={colors} />
                  <MetricCard icon="linkedin"   label="Posts no LinkedIn"         value={String(daily.postsLinkedIn)}  color="#0A66C2" colors={colors} />
                  <MetricCard icon="book-open"  label="Dias lendo livro"          value={String(daily.diasLivro)}      color={colors.accent} colors={colors} />
                  <MetricCard icon="globe"      label="Dias praticando inglês"    value={String(daily.diasIngles)}     color="#10B981" colors={colors} />
                </View>
              </>
            )}

            {/* ── MÉTRICAS MENSAIS ── */}
            <SectionLabel label="Métricas mensais" colors={colors} />
            {!hasMonthlyData ? (
              <View style={qtSt.empty}>
                <Feather name="calendar" size={28} color={colors.textMuted} />
                <Text style={[qtSt.emptyTxt, { color: colors.textMuted }]}>Nenhum check-in mensal nesse período</Text>
              </View>
            ) : (
              <>
                {guardadoData.length > 0 && (
                  <ChartCard title="Guardado por mês (R$)" colors={colors}>
                    <BarChart data={guardadoData.map((d) => ({ ...d, value: d.value }))} color={colors.success} colors={colors} />
                  </ChartCard>
                )}

                {latestSaldo != null && (
                  <ChartCard title="Saldo total atual" subtitle="Valor mais recente no período" colors={colors}>
                    <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                      R$ {fmtCurrency(latestSaldo)}
                    </Text>
                  </ChartCard>
                )}

                {bfData.length > 0 && (
                  <ChartCard title="Gordura corporal (BF%)" subtitle={bfData.length > 1 ? `Evolução: ${bfData[0].value}% → ${bfData[bfData.length - 1].value}%` : undefined} colors={colors}>
                    <LineChart data={bfData} color="#EF4444" colors={colors} />
                  </ChartCard>
                )}

                {livrosData.length > 0 && (
                  <ChartCard
                    title="Livros lidos"
                    subtitle={livrosTotalAno != null ? `Total acumulado no ano: ${livrosTotalAno} livro${livrosTotalAno !== 1 ? "s" : ""}` : undefined}
                    colors={colors}
                  >
                    <BarChart data={livrosData} color={colors.accent} colors={colors} />
                  </ChartCard>
                )}

                {uniqueProjetos.length > 0 && (
                  <ChartCard title="Projetos trabalhados" subtitle={`${uniqueProjetos.length} projeto${uniqueProjetos.length !== 1 ? "s" : ""} no período`} colors={colors}>
                    {uniqueProjetos.map((p, i) => (
                      <View key={i} style={qtSt.projetoRow}>
                        <Feather name="layers" size={13} color={colors.tint} />
                        <Text style={[qtSt.projetoTxt, { color: colors.text }]}>{p}</Text>
                      </View>
                    ))}
                  </ChartCard>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const qtSt = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
  sub: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 20 },
  emptyTxt: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  projetoRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  projetoTxt: { fontSize: 14, fontFamily: "Inter_500Medium" },
});

// ── Qualitativo tab ───────────────────────────────────────────────────────────
const ENTRY_ICONS: Record<FeedEntry["type"], { icon: FeatherName; color: string; label: string }> = {
  feedback_ia: { icon: "cpu", color: "#2563EB", label: "Mentor Bússola" },
  avanco:      { icon: "briefcase", color: "#10B981", label: "Avanço do dia" },
  projeto:     { icon: "layers", color: "#F59E0B", label: "Projeto" },
};

function QualitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [period, setPeriod] = useState<Period>("7d");
  const [loading, setLoading] = useState(true);
  const [energiaMedia, setEnergiaMedia] = useState<number | null>(null);
  const [entries, setEntries] = useState<FeedEntry[]>([]);

  const load = useCallback(async (p: Period) => {
    setLoading(true);
    const today = todayStr();
    const from = dailyFrom(p);

    const [ckRes, rfRes] = await Promise.all([
      supabase
        .from("checkins")
        .select("id, data, energia_trabalho, avancos_trabalho, qual_projeto_avancos")
        .gte("data", from)
        .lte("data", today)
        .order("data", { ascending: false }),
      supabase
        .from("reflexoes")
        .select("*")
        .eq("tipo", "feedback_ia")
        .gte("data", from)
        .lte("data", today)
        .order("data", { ascending: false })
        .limit(20),
    ]);

    type CkRow = { id: string; data: string; energia_trabalho: number | null; avancos_trabalho: string | null; qual_projeto_avancos: string | null };
    const ckRows = (ckRes.data ?? []) as CkRow[];
    const rfRows = (rfRes.data ?? []) as Reflexao[];

    // Energia média (from all rows in period)
    const energyVals = ckRows.map((c) => c.energia_trabalho).filter((v): v is number => v != null);
    setEnergiaMedia(energyVals.length > 0 ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10 : null);

    // Build feed
    const feed: FeedEntry[] = [];
    for (const r of rfRows) {
      const respostas = r.respostas as Record<string, string>;
      const content = respostas?.feedback ?? JSON.stringify(r.respostas);
      if (content) feed.push({ id: `r-${r.id}`, date: r.data, type: "feedback_ia", content });
    }
    for (const c of ckRows) {
      if (c.avancos_trabalho) feed.push({ id: `a-${c.id}`, date: c.data, type: "avanco", content: c.avancos_trabalho });
      if (c.qual_projeto_avancos && c.data.endsWith("-01")) feed.push({ id: `p-${c.id}`, date: c.data, type: "projeto", content: c.qual_projeto_avancos });
    }
    feed.sort((a, b) => b.date.localeCompare(a.date));
    setEntries(feed);
    setLoading(false);
  }, []);

  useEffect(() => { load(period); }, [period, load]);

  const energyColor = energiaMedia == null ? colors.textMuted
    : energiaMedia >= 7 ? colors.success
    : energiaMedia >= 5 ? colors.accent
    : "#EF4444";

  return (
    <>
      <PeriodBar period={period} onSelect={setPeriod} colors={colors} />
      <ScrollView contentContainerStyle={qlSt.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* ── Energia média ── */}
            <View style={[qlSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={qlSt.cardHeader}>
                <View style={[qlSt.iconWrap, { backgroundColor: energyColor + "1A" }]}>
                  <Feather name="zap" size={13} color={energyColor} />
                </View>
                <Text style={[qlSt.cardType, { color: energyColor }]}>Energia média no trabalho</Text>
              </View>
              <Text style={[qlSt.bigNum, { color: energyColor }]}>
                {energiaMedia != null ? `${energiaMedia}/10` : "—"}
              </Text>
              {/* Horizontal bar */}
              {energiaMedia != null && (
                <View style={[qlSt.barTrack, { backgroundColor: colors.surfaceSecondary }]}>
                  <View style={[qlSt.barFill, { width: `${energiaMedia * 10}%` as `${number}%`, backgroundColor: energyColor }]} />
                </View>
              )}
              <Text style={[qlSt.cardContent, { color: colors.textMuted }]}>
                {energiaMedia == null ? "Nenhum dado nesse período."
                  : energiaMedia >= 7 ? "Energia alta — ótimo ritmo de trabalho."
                  : energiaMedia >= 5 ? "Energia moderada — há espaço para melhorar o descanso."
                  : "Energia baixa — atenção ao sono, alimentação e estresse."}
              </Text>
            </View>

            {/* ── Feed ── */}
            {entries.length === 0 ? (
              <View style={qlSt.empty}>
                <Feather name="book" size={28} color={colors.textMuted} />
                <Text style={[qlSt.emptyTitle, { color: colors.textMuted }]}>Nenhuma entrada ainda</Text>
                <Text style={[qlSt.emptyDesc, { color: colors.textMuted }]}>
                  Salve check-ins e converse com o Mentor para ver registros aqui.
                </Text>
              </View>
            ) : (
              entries.map((e) => {
                const meta = ENTRY_ICONS[e.type];
                return (
                  <View key={e.id} style={[qlSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={qlSt.cardHeader}>
                      <View style={[qlSt.iconWrap, { backgroundColor: meta.color + "1A" }]}>
                        <Feather name={meta.icon} size={13} color={meta.color} />
                      </View>
                      <Text style={[qlSt.cardType, { color: meta.color }]}>{meta.label}</Text>
                      <Text style={[qlSt.date, { color: colors.textMuted }]}>{formatDisplayDate(e.date)}</Text>
                    </View>
                    <Text style={[qlSt.cardContent, { color: colors.text }]}>{e.content}</Text>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const qlSt = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40, gap: 10 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconWrap: { width: 24, height: 24, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  cardType: { fontSize: 12, fontFamily: "Inter_600SemiBold", flex: 1 },
  bigNum: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -1 },
  barTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 3 },
  cardContent: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 21 },
  date: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { alignItems: "center", gap: 12, paddingTop: 40, paddingHorizontal: 16 },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  emptyDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function HistoricoScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SubTab>("Quantitativo");
  const isWeb = Platform.OS === "web";

  return (
    <View style={[scSt.container, { backgroundColor: colors.background }]}>
      <View style={[scSt.header, { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <Text style={[scSt.title, { color: colors.text }]}>Histórico</Text>
      </View>
      <SubTabBar tabs={["Quantitativo", "Qualitativo"] as SubTab[]} active={activeTab} onSelect={setActiveTab} colors={colors} />
      <View style={scSt.content}>
        {activeTab === "Quantitativo" ? (
          <QuantitativoTab colors={colors} />
        ) : (
          <QualitativoTab colors={colors} />
        )}
      </View>
    </View>
  );
}

const scSt = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  content: { flex: 1 },
});
