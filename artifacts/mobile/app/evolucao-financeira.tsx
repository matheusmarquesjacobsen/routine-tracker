import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import Svg, { G, Rect, Text as SvgText } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { supabase } from "@/lib/supabase";

// ── Types ─────────────────────────────────────────────────────────────────────
type FinPeriod = "3m" | "6m" | "12m" | "Ano" | "Personalizado";
type DateRange = { from: string; to: string };
type MonthRow = {
  id: string;
  data: string;
  valor_guardado_mes: number | null;
  saldo_total_atual: number | null;
};

// ── Date helpers ──────────────────────────────────────────────────────────────
function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function todayStr(): string { return toDateStr(new Date()); }

function calcFrom(p: Exclude<FinPeriod, "Personalizado">): string {
  if (p === "Ano") {
    return `${new Date().getFullYear()}-01-01`;
  }
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const back = p === "3m" ? 2 : p === "6m" ? 5 : 11;
  month -= back;
  if (month < 0) { month += 12; year -= 1; }
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

const MONTH_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MONTH_LONG  = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
                     "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function shortLabel(dateStr: string): string {
  return MONTH_SHORT[Number(dateStr.split("-")[1]) - 1] ?? "";
}
function longLabel(dateStr: string): string {
  const [y, m] = dateStr.split("-").map(Number);
  return `${MONTH_LONG[m - 1]} ${y}`;
}
function fmtCurrency(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function fmtBarLabel(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return String(n);
}
function formatCompact(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

// ── Date picker modal (same pattern as Histórico) ─────────────────────────────
function DatePickerModal({
  visible, title, initialDate, onClose, onSelect, colors,
}: {
  visible: boolean; title: string; initialDate: string;
  onClose: () => void; onSelect: (d: string) => void; colors: typeof Colors.light;
}) {
  const [year, setYear] = useState(() => Number(initialDate.split("-")[0]));
  const [month, setMonth] = useState(() => Number(initialDate.split("-")[1]) - 1);
  const today = new Date();
  const DAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const goBack = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); };
  const goFwd  = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={dpm.overlay} onPress={onClose} />
      <View style={[dpm.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[dpm.handle, { backgroundColor: colors.border }]} />
        <Text style={[dpm.title, { color: colors.text }]}>{title}</Text>
        <View style={dpm.navRow}>
          <TouchableOpacity onPress={goBack} style={dpm.navBtn}><Feather name="chevron-left" size={20} color={colors.tint} /></TouchableOpacity>
          <Text style={[dpm.navLabel, { color: colors.text }]}>{MONTH_SHORT[month]} {year}</Text>
          <TouchableOpacity onPress={goFwd} style={dpm.navBtn}><Feather name="chevron-right" size={20} color={colors.tint} /></TouchableOpacity>
        </View>
        <View style={dpm.dayNames}>{DAYS.map((d, i) => <Text key={i} style={[dpm.dayName, { color: colors.textMuted }]}>{d}</Text>)}</View>
        <View style={dpm.grid}>
          {cells.map((d, i) => {
            if (d == null) return <View key={i} style={dpm.cell} />;
            const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const isFuture = new Date(year, month, d) > today;
            return (
              <TouchableOpacity key={i} style={dpm.cell} onPress={() => { if (!isFuture) { onSelect(ds); onClose(); } }} disabled={isFuture}>
                <Text style={[dpm.dayNum, { color: isFuture ? colors.textMuted : colors.text }]}>{d}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}
const dpm = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#00000040" },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 20, paddingBottom: 40 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 16 },
  title: { fontSize: 16, fontFamily: "Inter_600SemiBold", marginBottom: 16 },
  navRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  navBtn: { padding: 8 },
  navLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  dayNames: { flexDirection: "row", marginBottom: 6 },
  dayName: { flex: 1, textAlign: "center", fontSize: 11, fontFamily: "Inter_500Medium" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  dayNum: { fontSize: 13, fontFamily: "Inter_400Regular" },
});

// ── Bar chart ─────────────────────────────────────────────────────────────────
type ChartPoint = { label: string; value: number };
function BarChart({ data, color, colors }: { data: ChartPoint[]; color: string; colors: typeof Colors.light }) {
  const { width: screenW } = useWindowDimensions();
  const W = screenW - 64;
  const H = 140;
  const PAD = { top: 26, bottom: 24, left: 4, right: 4 };
  const maxVal = Math.max(...data.map(d => d.value), 1);
  const n = data.length;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const totalGap = chartW * 0.3;
  const barW = (chartW - totalGap) / n;
  const gap = n > 1 ? totalGap / (n + 1) : (chartW - barW) / 2;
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
              <SvgText x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="10" fill={colors.text as string}>
                {fmtBarLabel(d.value)}
              </SvgText>
            )}
            <SvgText x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize="10" fill={colors.textMuted as string}>
              {d.label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

// ── Summary card ─────────────────────────────────────────────────────────────
function SumCard({ label, value, sub, color, colors }: {
  label: string; value: string; sub?: string; color: string; colors: typeof Colors.light;
}) {
  return (
    <View style={[sc.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[sc.label, { color: colors.textMuted }]} numberOfLines={2}>{label}</Text>
      <Text style={[sc.value, { color }]}>{value}</Text>
      {sub ? <Text style={[sc.sub, { color: colors.textMuted }]}>{sub}</Text> : null}
    </View>
  );
}
const sc = StyleSheet.create({
  card: { width: "48%", borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 4, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  label: { fontSize: 11, fontFamily: "Inter_400Regular", lineHeight: 15 },
  value: { fontSize: 20, fontFamily: "Inter_700Bold", letterSpacing: -0.5, marginTop: 2 },
  sub: { fontSize: 10, fontFamily: "Inter_400Regular" },
});

// ── Chart card ────────────────────────────────────────────────────────────────
function ChartCard({ title, children, colors }: {
  title: string; children: React.ReactNode; colors: typeof Colors.light;
}) {
  return (
    <View style={[cc.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[cc.title, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}
const cc = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1, marginBottom: 10 },
  title: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
});

// ── Section label ─────────────────────────────────────────────────────────────
function SectionLabel({ label, colors }: { label: string; colors: typeof Colors.light }) {
  return (
    <View style={[sl.row, { borderBottomColor: colors.border }]}>
      <Text style={[sl.txt, { color: colors.tint }]}>{label.toUpperCase()}</Text>
    </View>
  );
}
const sl = StyleSheet.create({
  row: { paddingTop: 20, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 12 },
  txt: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 1.1 },
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function EvolucaoFinanceiraScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const [period, setPeriod] = useState<FinPeriod>("6m");
  const [customRange, setCustomRange] = useState<DateRange>({ from: calcFrom("6m"), to: todayStr() });
  const [pickerTarget, setPickerTarget] = useState<"from" | "to" | null>(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<MonthRow[]>([]);

  const getRange = (): DateRange => {
    if (period === "Personalizado") return customRange;
    return { from: calcFrom(period as Exclude<FinPeriod, "Personalizado">), to: todayStr() };
  };

  const load = useCallback(async () => {
    setLoading(true);
    const range = getRange();
    const { data, error } = await supabase
      .from("checkins")
      .select("id, data, valor_guardado_mes, saldo_total_atual")
      .gte("data", range.from)
      .lte("data", range.to)
      .order("data", { ascending: true });
    if (error) { console.warn("[EvolFin] query error:", error.message); }
    // Client-side filter: only month-start records (YYYY-MM-01)
    const monthly = (data ?? []).filter((r: any) => r.data.endsWith("-01")) as MonthRow[];
    setRows(monthly);
    setLoading(false);
  }, [period, customRange]);

  useEffect(() => { load(); }, [load]);

  // ── Calculations ──────────────────────────────────────────────────────────
  const range = getRange();

  // 1. Saldo atual — most recent non-null
  const saldoRows = rows.filter(r => r.saldo_total_atual != null);
  const latestSaldo = saldoRows.length > 0 ? saldoRows[saldoRows.length - 1].saldo_total_atual! : null;

  // 2. Guardado no período — SUM
  const guardadoRows = rows.filter(r => r.valor_guardado_mes != null);
  const totalGuardado = guardadoRows.reduce((s, r) => s + r.valor_guardado_mes!, 0);

  // 3. Variação no período — latest saldo minus earliest saldo
  const earliestSaldo = saldoRows.length > 0 ? saldoRows[0].saldo_total_atual! : null;
  const variacao = saldoRows.length >= 2 ? latestSaldo! - earliestSaldo! : 0;

  // 4. Média mensal guardada
  const mediaGuardado = guardadoRows.length > 0 ? totalGuardado / guardadoRows.length : 0;

  // Chart data — bar charts only
  const saldoChartData: ChartPoint[] = saldoRows.map(r => ({ label: shortLabel(r.data), value: r.saldo_total_atual! }));
  const guardadoChartData: ChartPoint[] = guardadoRows.map(r => ({ label: shortLabel(r.data), value: r.valor_guardado_mes! }));

  // Best month for guardado
  const bestGuardadoRow = guardadoRows.length > 0
    ? guardadoRows.reduce((best, r) => r.valor_guardado_mes! > best.valor_guardado_mes! ? r : best)
    : null;

  const hasData = rows.length > 0 && (latestSaldo != null || totalGuardado > 0);

  const PERIODS: FinPeriod[] = ["3m", "6m", "12m", "Ano", "Personalizado"];

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[s.header, { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Feather name="chevron-left" size={26} color={colors.tint} />
        </TouchableOpacity>
        <Text style={[s.title, { color: colors.text }]}>Evolução financeira</Text>
        <View style={s.backBtn} />
      </View>

      {/* Period filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexShrink: 0 }} contentContainerStyle={s.pillRow}>
        {PERIODS.map(p => {
          const active = period === p;
          return (
            <TouchableOpacity
              key={p}
              style={[s.pill, { borderColor: active ? colors.tint : colors.border, backgroundColor: active ? colors.tint : colors.surface }]}
              onPress={() => setPeriod(p)}
            >
              <Text style={[s.pillTxt, { color: active ? "#fff" : colors.textMuted }]}>{p}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Custom range chips */}
      {period === "Personalizado" && (
        <View style={s.customRow}>
          <TouchableOpacity style={[s.dateChip, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => setPickerTarget("from")}>
            <Feather name="calendar" size={13} color={colors.tint} />
            <Text style={[s.dateChipTxt, { color: colors.text }]}>De: {formatCompact(customRange.from)}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textMuted }}>→</Text>
          <TouchableOpacity style={[s.dateChip, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => setPickerTarget("to")}>
            <Feather name="calendar" size={13} color={colors.tint} />
            <Text style={[s.dateChipTxt, { color: colors.text }]}>Até: {formatCompact(customRange.to)}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Content */}
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
        ) : !hasData ? (
          <View style={s.empty}>
            <Feather name="trending-up" size={32} color={colors.textMuted} />
            <Text style={[s.emptyTitle, { color: colors.text }]}>Sem dados financeiros</Text>
            <Text style={[s.emptyDesc, { color: colors.textMuted }]}>
              Preencha o check-in mensal com valores de saldo e aporte para ver a evolução aqui.
            </Text>
          </View>
        ) : (
          <>
            {/* ── Summary cards ── */}
            <SectionLabel label="Resumo do período" colors={colors} />
            <View style={s.cardGrid}>
              <SumCard
                label="Saldo atual"
                value={latestSaldo != null ? `R$ ${fmtCurrency(latestSaldo)}` : "—"}
                sub="Valor mais recente"
                color={colors.tint}
                colors={colors}
              />
              <SumCard
                label="Guardado no período"
                value={totalGuardado > 0 ? `R$ ${fmtCurrency(totalGuardado)}` : "—"}
                sub={`${guardadoRows.length} mês${guardadoRows.length !== 1 ? "es" : ""}`}
                color={colors.success}
                colors={colors}
              />
              <SumCard
                label="Variação no período"
                value={saldoRows.length >= 2 ? `${variacao >= 0 ? "+" : ""}R$ ${fmtCurrency(variacao)}` : "—"}
                sub={saldoRows.length < 2 ? "Apenas 1 mês" : undefined}
                color={variacao >= 0 ? colors.success : "#EF4444"}
                colors={colors}
              />
              <SumCard
                label="Média mensal de aporte"
                value={mediaGuardado > 0 ? `R$ ${fmtCurrency(Math.round(mediaGuardado))}` : "—"}
                sub={guardadoRows.length > 0 ? `${guardadoRows.length} mês${guardadoRows.length !== 1 ? "es" : ""}` : undefined}
                color={colors.accent}
                colors={colors}
              />
            </View>

            {/* ── Chart 1: Saldo total por mês (BAR CHART) ── */}
            {saldoChartData.length > 0 && (
              <>
                <SectionLabel label="Saldo total por mês" colors={colors} />
                <ChartCard title="Saldo total por mês (R$)" colors={colors}>
                  <BarChart data={saldoChartData} color={colors.tint} colors={colors} />
                </ChartCard>
              </>
            )}

            {/* ── Chart 2: Quanto guardei por mês (BAR CHART) ── */}
            {guardadoChartData.length > 0 && (
              <>
                <SectionLabel label="Aporte mensal" colors={colors} />
                <ChartCard title="Quanto guardei por mês (R$)" colors={colors}>
                  <BarChart data={guardadoChartData} color={colors.success} colors={colors} />
                </ChartCard>
              </>
            )}

            {/* ── Monthly history list ── */}
            <SectionLabel label="Histórico mensal" colors={colors} />
            {rows.map((r) => (
              <View key={r.id} style={[s.histRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[s.histMonth, { color: colors.text }]}>{longLabel(r.data)}</Text>
                <View style={s.histFields}>
                  {r.valor_guardado_mes != null ? (
                    <View style={s.histField}>
                      <Text style={[s.histFieldLabel, { color: colors.textMuted }]}>Guardado</Text>
                      <Text style={[s.histFieldValue, { color: colors.success }]}>R$ {fmtCurrency(r.valor_guardado_mes)}</Text>
                    </View>
                  ) : null}
                  {r.saldo_total_atual != null ? (
                    <View style={s.histField}>
                      <Text style={[s.histFieldLabel, { color: colors.textMuted }]}>Saldo final</Text>
                      <Text style={[s.histFieldValue, { color: colors.text }]}>R$ {fmtCurrency(r.saldo_total_atual)}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}

            {/* ── Insight block ── */}
            <SectionLabel label="Leitura do período" colors={colors} />
            <View style={[s.insightCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
              {totalGuardado > 0 && (
                <View style={s.insightRow}>
                  <Feather name="arrow-up-circle" size={15} color={colors.success} />
                  <Text style={[s.insightTxt, { color: colors.text }]}>
                    Você guardou <Text style={s.insightBold}>R$ {fmtCurrency(totalGuardado)}</Text> no período selecionado.
                  </Text>
                </View>
              )}
              {saldoRows.length >= 2 && (
                <View style={s.insightRow}>
                  <Feather name={variacao >= 0 ? "trending-up" : "trending-down"} size={15} color={variacao >= 0 ? colors.success : "#EF4444"} />
                  <Text style={[s.insightTxt, { color: colors.text }]}>
                    Seu saldo total {variacao >= 0 ? "cresceu" : "caiu"}{" "}
                    <Text style={s.insightBold}>R$ {fmtCurrency(Math.abs(variacao))}</Text> no período.
                  </Text>
                </View>
              )}
              {mediaGuardado > 0 && (
                <View style={s.insightRow}>
                  <Feather name="calendar" size={15} color={colors.tint} />
                  <Text style={[s.insightTxt, { color: colors.text }]}>
                    Sua média mensal de aporte foi{" "}
                    <Text style={s.insightBold}>R$ {fmtCurrency(Math.round(mediaGuardado))}</Text>.
                  </Text>
                </View>
              )}
              {bestGuardadoRow != null && guardadoRows.length > 1 && (
                <View style={s.insightRow}>
                  <Feather name="star" size={15} color={colors.accent} />
                  <Text style={[s.insightTxt, { color: colors.text }]}>
                    Seu melhor mês de aporte foi{" "}
                    <Text style={s.insightBold}>{longLabel(bestGuardadoRow.data)}</Text>{" "}
                    com R$ {fmtCurrency(bestGuardadoRow.valor_guardado_mes!)}.
                  </Text>
                </View>
              )}
              {latestSaldo != null && (
                <View style={s.insightRow}>
                  <Feather name="dollar-sign" size={15} color={colors.tint} />
                  <Text style={[s.insightTxt, { color: colors.text }]}>
                    Seu saldo atual registrado é{" "}
                    <Text style={s.insightBold}>R$ {fmtCurrency(latestSaldo)}</Text>.
                  </Text>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Date picker modals */}
      <DatePickerModal
        visible={pickerTarget === "from"}
        title="Data inicial"
        initialDate={customRange.from}
        onClose={() => setPickerTarget(null)}
        onSelect={(d) => setCustomRange(r => ({ ...r, from: d }))}
        colors={colors}
      />
      <DatePickerModal
        visible={pickerTarget === "to"}
        title="Data final"
        initialDate={customRange.to}
        onClose={() => setPickerTarget(null)}
        onSelect={(d) => setCustomRange(r => ({ ...r, to: d }))}
        colors={colors}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 36, alignItems: "flex-start" },
  title: { fontSize: 20, fontFamily: "Inter_700Bold", letterSpacing: -0.3 },
  pillRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  pill: { height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  pillTxt: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  customRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  dateChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  dateChipTxt: { fontSize: 12, fontFamily: "Inter_500Medium" },
  scroll: { padding: 16, paddingBottom: 120 },
  cardGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  histRow: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 3, elevation: 1 },
  histMonth: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  histFields: { flexDirection: "row", gap: 24 },
  histField: { gap: 2 },
  histFieldLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  histFieldValue: { fontSize: 15, fontFamily: "Inter_700Bold" },
  insightCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12, marginBottom: 10 },
  insightRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  insightTxt: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20 },
  insightBold: { fontFamily: "Inter_600SemiBold" },
  empty: { alignItems: "center", gap: 14, paddingTop: 60, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  emptyDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
});
