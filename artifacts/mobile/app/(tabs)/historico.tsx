import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { supabase } from "@/lib/supabase";
import type { Checkin, Reflexao } from "@/lib/supabase";

type FeatherName = ComponentProps<typeof Feather>["name"];
type SubTab = "Quantitativo" | "Qualitativo";
type Period = "7d" | "30d" | "3m" | "Ano" | "Personalizado";

const PERIOD_DAYS: Record<Exclude<Period, "Personalizado">, number> = {
  "7d": 7,
  "30d": 30,
  "3m": 90,
  "Ano": 365,
};

type DateRange = { from: string; to: string };

// ── Date helpers ──────────────────────────────────────────────────────────────
function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayStr(): string { return toDateStr(new Date()); }

function rangeFromPeriod(p: Exclude<Period, "Personalizado">): DateRange {
  const d = new Date();
  d.setDate(d.getDate() - PERIOD_DAYS[p]);
  return { from: toDateStr(d), to: todayStr() };
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

function formatMonthLabel(year: number, month: number): string {
  const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${months[month]} ${year}`;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

// ── Sub-tab bar ───────────────────────────────────────────────────────────────
function SubTabBar<T extends string>({
  tabs, active, onSelect, colors,
}: { tabs: T[]; active: T; onSelect: (t: T) => void; colors: typeof Colors.light }) {
  return (
    <View style={[subTabStyles.bar, { borderBottomColor: colors.border }]}>
      {tabs.map((t) => (
        <TouchableOpacity
          key={t}
          onPress={() => onSelect(t)}
          style={[subTabStyles.tab, active === t && { borderBottomColor: colors.tint, borderBottomWidth: 2 }]}
        >
          <Text style={[subTabStyles.label, { color: active === t ? colors.tint : colors.textMuted }]}>{t}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
const subTabStyles = StyleSheet.create({
  bar: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, marginBottom: -StyleSheet.hairlineWidth },
  label: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

// ── Period filter bar ─────────────────────────────────────────────────────────
function PeriodBar({
  period, onSelect, onCustom, colors,
}: { period: Period; onSelect: (p: Period) => void; onCustom: () => void; colors: typeof Colors.light }) {
  const options: Period[] = ["7d", "30d", "3m", "Ano", "Personalizado"];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={pb.row}>
      {options.map((p) => (
        <TouchableOpacity
          key={p}
          onPress={() => p === "Personalizado" ? onCustom() : onSelect(p)}
          style={[pb.btn, { backgroundColor: period === p ? colors.tint : colors.surface, borderColor: period === p ? colors.tint : colors.border }]}
        >
          <Text style={[pb.label, { color: period === p ? "#fff" : colors.textMuted }]}>{p}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}
const pb = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  btn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },
  label: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
});

// ── Date range picker modal ───────────────────────────────────────────────────
// Two-month calendar view, implemented in pure React Native.
// User taps dates to select from/to range.
function DateRangePicker({
  visible,
  onClose,
  onSelect,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (range: DateRange) => void;
  colors: typeof Colors.light;
}) {
  const today = new Date();
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  // Show two months: previous and current
  const [baseYear, setBaseYear] = useState(today.getFullYear());
  const [baseMonth, setBaseMonth] = useState(today.getMonth());

  const prevMonth = baseMonth === 0 ? { y: baseYear - 1, m: 11 } : { y: baseYear, m: baseMonth - 1 };
  const months = [prevMonth, { y: baseYear, m: baseMonth }];

  const handleDayPress = (dateStr: string) => {
    if (!fromDate || (fromDate && toDate)) {
      setFromDate(dateStr);
      setToDate(null);
    } else {
      if (dateStr < fromDate) {
        setFromDate(dateStr);
        setToDate(null);
      } else {
        setToDate(dateStr);
      }
    }
  };

  const inRange = (dateStr: string) => {
    if (!fromDate || !toDate) return false;
    return dateStr > fromDate && dateStr < toDate;
  };
  const isFrom = (d: string) => d === fromDate;
  const isTo = (d: string) => d === toDate;

  const handleConfirm = () => {
    if (fromDate && toDate) {
      onSelect({ from: fromDate, to: toDate });
    } else if (fromDate) {
      onSelect({ from: fromDate, to: fromDate });
    }
  };

  const goBack = () => {
    if (baseMonth === 0) { setBaseYear(y => y - 1); setBaseMonth(11); }
    else setBaseMonth(m => m - 1);
  };
  const goForward = () => {
    if (baseMonth === 11) { setBaseYear(y => y + 1); setBaseMonth(0); }
    else setBaseMonth(m => m + 1);
  };

  const DAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={drp.overlay} onPress={onClose} />
      <View style={[drp.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[drp.handle, { backgroundColor: colors.border }]} />
        <Text style={[drp.title, { color: colors.text }]}>Selecionar período</Text>

        {/* Month navigation */}
        <View style={drp.navRow}>
          <TouchableOpacity onPress={goBack} style={drp.navBtn}>
            <Feather name="chevron-left" size={20} color={colors.tint} />
          </TouchableOpacity>
          <Text style={[drp.navLabel, { color: colors.text }]}>
            {formatMonthLabel(prevMonth.y, prevMonth.m)} – {formatMonthLabel(baseYear, baseMonth)}
          </Text>
          <TouchableOpacity onPress={goForward} style={drp.navBtn}>
            <Feather name="chevron-right" size={20} color={colors.tint} />
          </TouchableOpacity>
        </View>

        {/* Two calendars */}
        {months.map(({ y, m }, mi) => {
          const daysInMonth = getDaysInMonth(y, m);
          const firstDow = getFirstDayOfWeek(y, m);
          const cells: (number | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
          while (cells.length % 7 !== 0) cells.push(null);

          return (
            <View key={`${y}-${m}`} style={drp.calWrap}>
              <Text style={[drp.monthLabel, { color: colors.textMuted }]}>{formatMonthLabel(y, m)}</Text>
              <View style={drp.weekRow}>
                {DAYS.map((d, i) => (
                  <Text key={i} style={[drp.dayHead, { color: colors.textMuted }]}>{d}</Text>
                ))}
              </View>
              <View style={drp.grid}>
                {cells.map((day, i) => {
                  if (!day) return <View key={i} style={drp.dayCell} />;
                  const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const isF = isFrom(ds), isT = isTo(ds), inR = inRange(ds);
                  const isToday = ds === toDateStr(today);
                  return (
                    <TouchableOpacity
                      key={i}
                      onPress={() => handleDayPress(ds)}
                      style={[
                        drp.dayCell,
                        inR && { backgroundColor: colors.tint + "22" },
                        (isF || isT) && { backgroundColor: colors.tint, borderRadius: 20 },
                      ]}
                    >
                      <Text style={[
                        drp.dayTxt,
                        { color: (isF || isT) ? "#fff" : isToday ? colors.tint : colors.text },
                        isToday && !isF && !isT && { fontFamily: "Inter_700Bold" },
                      ]}>
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}

        {fromDate && (
          <Text style={[drp.selectionInfo, { color: colors.textMuted }]}>
            {fromDate && !toDate
              ? `De: ${formatDisplayDate(fromDate)} — selecione a data final`
              : `${formatDisplayDate(fromDate!)} → ${formatDisplayDate(toDate!)}`
            }
          </Text>
        )}

        <View style={drp.actions}>
          <TouchableOpacity onPress={onClose} style={[drp.btn, { borderColor: colors.border, borderWidth: 1 }]}>
            <Text style={[drp.btnTxt, { color: colors.textMuted }]}>Fechar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleConfirm}
            style={[drp.btn, { backgroundColor: fromDate ? colors.tint : colors.border }]}
            disabled={!fromDate}
          >
            <Text style={[drp.btnTxt, { color: "#fff" }]}>Selecionar data</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
const drp = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: StyleSheet.hairlineWidth, padding: 20, paddingBottom: Platform.OS === "ios" ? 40 : 24, gap: 14 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center" },
  title: { fontSize: 17, fontFamily: "Inter_700Bold", textAlign: "center" },
  navRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navBtn: { padding: 6 },
  navLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  calWrap: { gap: 6 },
  monthLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  weekRow: { flexDirection: "row" },
  dayHead: { flex: 1, textAlign: "center", fontSize: 11, fontFamily: "Inter_500Medium", paddingVertical: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: `${100 / 7}%` as `${number}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  dayTxt: { fontSize: 13, fontFamily: "Inter_400Regular" },
  selectionInfo: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  btn: { flex: 1, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  btnTxt: { fontSize: 14, fontFamily: "Inter_700Bold" },
});

// ── Metric card ───────────────────────────────────────────────────────────────
function MetricCard({
  icon, label, value, unit, sub, color, colors, wide,
}: {
  icon: FeatherName;
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  color: string;
  colors: typeof Colors.light;
  wide?: boolean;
}) {
  return (
    <View style={[metricStyles.card, wide && metricStyles.wide, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[metricStyles.iconWrap, { backgroundColor: color + "1A" }]}>
        <Feather name={icon} size={16} color={color} />
      </View>
      <Text style={[metricStyles.value, { color: colors.text }]}>
        {value}
        {unit && <Text style={[metricStyles.unit, { color: colors.textMuted }]}> {unit}</Text>}
      </Text>
      <Text style={[metricStyles.label, { color: colors.textMuted }]} numberOfLines={2}>{label}</Text>
      {sub && <Text style={[metricStyles.sub, { color: colors.textMuted }]}>{sub}</Text>}
    </View>
  );
}
const metricStyles = StyleSheet.create({
  card: { width: "48%", borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  wide: { width: "100%" },
  iconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  value: { fontSize: 24, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  unit: { fontSize: 13, fontFamily: "Inter_400Regular" },
  label: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 16 },
  sub: { fontSize: 11, fontFamily: "Inter_400Regular", lineHeight: 15, marginTop: -2 },
});

// ── Section divider label ─────────────────────────────────────────────────────
function SectionLabel({ label, colors }: { label: string; colors: typeof Colors.light }) {
  return (
    <Text style={[slb.txt, { color: colors.textMuted }]}>{label.toUpperCase()}</Text>
  );
}
const slb = StyleSheet.create({
  txt: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 1.1, marginTop: 16, marginBottom: 4, marginHorizontal: 4 },
});

// ── Data types ────────────────────────────────────────────────────────────────
type FullCheckin = Checkin & {
  energia_trabalho: number | null;
  valor_guardado_mes: number | null;
  saldo_total_atual: number | null;
  bf_atual: number | null;
  livros_total_ano: number | null;
  seguidores_linkedin_mes: number | null;
  impressoes_mes: number | null;
  qual_projeto_avancos: string | null;
};

type QuantMetrics = {
  totalDaily: number;
  diasTreinados: number;
  pctRefeicoes: number;
  pctSono7h: number;
  postsLinkedIn: number;
  diasLivro: number;
  diasIngles: number;
  energiaMedia: number | null;
  // monthly
  dinheiroGuardado: number | null;
  saldoAtual: number | null;
  bfAtual: number | null;
  bfDelta: number | null;
  livrosNoAno: number | null;
  projetos: string[];
  segAtual: number | null;
  segDelta: number | null;
  impAtual: number | null;
  impDelta: number | null;
};

function calcQuantMetrics(rows: FullCheckin[]): QuantMetrics {
  const daily = rows.filter((r) => !isMonthlyRow(r));
  const monthly = rows.filter((r) => isMonthlyRow(r)).sort((a, b) => a.data.localeCompare(b.data));

  const n = daily.length;
  let mealsTrue = 0, mealsTotal = 0;
  const energyVals: number[] = [];

  for (const c of daily) {
    for (const m of [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok]) {
      if (m !== null && m !== undefined) { mealsTotal++; if (m) mealsTrue++; }
    }
    if (c.energia_trabalho != null) energyVals.push(c.energia_trabalho as number);
  }

  // Monthly-derived values
  const withSaldo = monthly.filter((r) => r.saldo_total_atual != null);
  const withBf    = monthly.filter((r) => r.bf_atual != null);
  const withLivros = monthly.filter((r) => r.livros_total_ano != null);
  const withSeg   = monthly.filter((r) => r.seguidores_linkedin_mes != null);
  const withImp   = monthly.filter((r) => r.impressoes_mes != null);

  const bfLast  = withBf.length > 0 ? withBf[withBf.length - 1].bf_atual : null;
  const bfFirst = withBf.length > 1 ? withBf[0].bf_atual : null;
  const bfDelta = bfLast != null && bfFirst != null ? Math.round((bfLast - bfFirst) * 10) / 10 : null;

  const segLast  = withSeg.length > 0 ? withSeg[withSeg.length - 1].seguidores_linkedin_mes : null;
  const segFirst = withSeg.length > 1 ? withSeg[0].seguidores_linkedin_mes : null;
  const segDelta = segLast != null && segFirst != null ? segLast - segFirst : null;

  const impLast  = withImp.length > 0 ? withImp[withImp.length - 1].impressoes_mes : null;
  const impFirst = withImp.length > 1 ? withImp[0].impressoes_mes : null;
  const impDelta = impLast != null && impFirst != null ? impLast - impFirst : null;

  const dinheiro = monthly.reduce((s, r) => r.valor_guardado_mes != null ? s + r.valor_guardado_mes : s, 0);
  const dinheiroHasData = monthly.some((r) => r.valor_guardado_mes != null);

  const projetos = Array.from(
    new Set(
      monthly
        .filter((r) => r.qual_projeto_avancos)
        .map((r) => r.qual_projeto_avancos!.split(/[,.]/)[0].trim())
        .filter(Boolean)
    )
  );

  return {
    totalDaily: n,
    diasTreinados: daily.filter((c) => c.treinou === true).length,
    pctRefeicoes: mealsTotal > 0 ? Math.round((mealsTrue / mealsTotal) * 100) : 0,
    pctSono7h: n > 0 ? Math.round((daily.filter((c) => c.dormiu_7h === true).length / n) * 100) : 0,
    postsLinkedIn: daily.filter((c) => c.postou_linkedin === true).length,
    diasLivro: daily.filter((c) => c.leu_livro === true).length,
    diasIngles: daily.filter((c) => c.praticou_ingles === true).length,
    energiaMedia: energyVals.length > 0 ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10 : null,
    dinheiroGuardado: dinheiroHasData ? dinheiro : null,
    saldoAtual: withSaldo.length > 0 ? withSaldo[withSaldo.length - 1].saldo_total_atual : null,
    bfAtual: bfLast,
    bfDelta,
    livrosNoAno: withLivros.length > 0 ? withLivros[withLivros.length - 1].livros_total_ano : null,
    projetos,
    segAtual: segLast,
    segDelta,
    impAtual: impLast,
    impDelta,
  };
}

function isMonthlyRow(c: FullCheckin): boolean {
  return (
    c.data.endsWith("-01") &&
    (c.valor_guardado_mes != null || c.saldo_total_atual != null || c.bf_atual != null ||
     c.livros_total_ano != null || c.seguidores_linkedin_mes != null || c.impressoes_mes != null ||
     c.qual_projeto_avancos != null)
  );
}

function fmtCurrency(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtDelta(delta: number | null, unit = ""): string {
  if (delta == null) return "";
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta}${unit} no período`;
}

// ── Quantitativo tab ──────────────────────────────────────────────────────────
function QuantitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [period, setPeriod] = useState<Period>("7d");
  const [customRange, setCustomRange] = useState<DateRange | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [metrics, setMetrics] = useState<QuantMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [rangeLabel, setRangeLabel] = useState("");

  const load = useCallback(async (range: DateRange) => {
    setLoading(true);
    const { data } = await supabase
      .from("checkins")
      .select("*")
      .gte("data", range.from)
      .lte("data", range.to)
      .order("data", { ascending: true });
    setMetrics(calcQuantMetrics((data ?? []) as FullCheckin[]));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (period === "Personalizado" && customRange) {
      setRangeLabel(`${formatDisplayDate(customRange.from)} – ${formatDisplayDate(customRange.to)}`);
      load(customRange);
    } else if (period !== "Personalizado") {
      const range = rangeFromPeriod(period as Exclude<Period, "Personalizado">);
      setRangeLabel("");
      load(range);
    }
  }, [period, customRange, load]);

  const m = metrics;

  return (
    <>
      <PeriodBar
        period={period}
        onSelect={(p) => setPeriod(p)}
        onCustom={() => setShowPicker(true)}
        colors={colors}
      />
      <DateRangePicker
        visible={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={(range) => { setCustomRange(range); setPeriod("Personalizado"); setShowPicker(false); }}
        colors={colors}
      />
      <ScrollView contentContainerStyle={quantStyles.scroll} showsVerticalScrollIndicator={false}>
        {rangeLabel ? (
          <Text style={[quantStyles.rangeLabel, { color: colors.textMuted }]}>{rangeLabel}</Text>
        ) : null}

        {loading || !m ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
        ) : m.totalDaily === 0 && m.dinheiroGuardado == null && m.bfAtual == null ? (
          <View style={quantStyles.empty}>
            <Feather name="bar-chart-2" size={32} color={colors.textMuted} />
            <Text style={[quantStyles.emptyText, { color: colors.textMuted }]}>Nenhum dado nesse período</Text>
          </View>
        ) : (
          <>
            {m.totalDaily > 0 && (
              <>
                <SectionLabel label="Hábitos diários" colors={colors} />
                <Text style={[quantStyles.sub, { color: colors.textMuted }]}>
                  {m.totalDaily} check-in{m.totalDaily !== 1 ? "s" : ""} diário{m.totalDaily !== 1 ? "s" : ""}
                </Text>
                <View style={quantStyles.grid}>
                  <MetricCard icon="activity" label="Dias treinados" value={String(m.diasTreinados)} color={colors.tint} colors={colors} />
                  <MetricCard icon="percent" label="Refeições na dieta" value={String(m.pctRefeicoes)} unit="%" color={colors.success} colors={colors} />
                  <MetricCard icon="moon" label="Noites com 7h sono" value={String(m.pctSono7h)} unit="%" color="#8B5CF6" colors={colors} />
                  <MetricCard icon="zap" label="Energia média" value={m.energiaMedia != null ? String(m.energiaMedia) : "—"} unit={m.energiaMedia != null ? "/10" : ""} color={colors.accent} colors={colors} />
                  <MetricCard icon="book-open" label="Dias lendo livro" value={String(m.diasLivro)} color={colors.accent} colors={colors} />
                  <MetricCard icon="globe" label="Dias praticando inglês" value={String(m.diasIngles)} color="#10B981" colors={colors} />
                  <MetricCard icon="linkedin" label="Posts no LinkedIn" value={String(m.postsLinkedIn)} color="#0A66C2" colors={colors} />
                </View>
              </>
            )}

            {(m.dinheiroGuardado != null || m.saldoAtual != null) && (
              <>
                <SectionLabel label="Financeiro" colors={colors} />
                <View style={quantStyles.grid}>
                  {m.dinheiroGuardado != null && (
                    <MetricCard icon="trending-up" label="Guardado no período" value={`R$ ${fmtCurrency(m.dinheiroGuardado)}`} color={colors.success} colors={colors} />
                  )}
                  {m.saldoAtual != null && (
                    <MetricCard icon="dollar-sign" label="Saldo total atual" value={`R$ ${fmtCurrency(m.saldoAtual)}`} color={colors.success} colors={colors} />
                  )}
                </View>
              </>
            )}

            {(m.bfAtual != null || m.livrosNoAno != null) && (
              <>
                <SectionLabel label="Fitness & Conhecimento" colors={colors} />
                <View style={quantStyles.grid}>
                  {m.bfAtual != null && (
                    <MetricCard
                      icon="activity"
                      label="Gordura corporal"
                      value={`${m.bfAtual}%`}
                      sub={m.bfDelta != null ? fmtDelta(m.bfDelta, " p.p.") : undefined}
                      color="#EF4444"
                      colors={colors}
                    />
                  )}
                  {m.livrosNoAno != null && (
                    <MetricCard icon="book" label="Livros lidos no ano" value={String(m.livrosNoAno)} color={colors.accent} colors={colors} />
                  )}
                </View>
              </>
            )}

            {(m.segAtual != null || m.impAtual != null) && (
              <>
                <SectionLabel label="LinkedIn" colors={colors} />
                <View style={quantStyles.grid}>
                  {m.segAtual != null && (
                    <MetricCard
                      icon="users"
                      label="Seguidores"
                      value={m.segAtual.toLocaleString("pt-BR")}
                      sub={m.segDelta != null ? fmtDelta(m.segDelta) : undefined}
                      color="#0A66C2"
                      colors={colors}
                    />
                  )}
                  {m.impAtual != null && (
                    <MetricCard
                      icon="bar-chart-2"
                      label="Impressões mensais"
                      value={m.impAtual.toLocaleString("pt-BR")}
                      sub={m.impDelta != null ? fmtDelta(m.impDelta) : undefined}
                      color="#0A66C2"
                      colors={colors}
                    />
                  )}
                </View>
              </>
            )}

            {m.projetos.length > 0 && (
              <>
                <SectionLabel label="Projetos trabalhados" colors={colors} />
                <View style={[quantStyles.projetoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {m.projetos.map((p, i) => (
                    <View key={i} style={quantStyles.projetoRow}>
                      <Feather name="layers" size={13} color={colors.tint} />
                      <Text style={[quantStyles.projetoTxt, { color: colors.text }]}>{p}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const quantStyles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 40 },
  sub: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 10 },
  rangeLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  empty: { alignItems: "center", gap: 12, paddingTop: 60 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  projetoCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  projetoRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  projetoTxt: { fontSize: 14, fontFamily: "Inter_500Medium" },
});

// ── Qualitativo tab ───────────────────────────────────────────────────────────
type QualInsight = {
  type: "energia" | "destaque" | "mentor";
  title: string;
  content: string;
  icon: FeatherName;
  color: string;
};

function computeHighlights(daily: FullCheckin[], colors: typeof Colors.light): QualInsight[] {
  const n = daily.length;
  if (n === 0) return [];
  const highlights: QualInsight[] = [];

  const treinoPct = daily.filter((c) => c.treinou === true).length / n;
  if (treinoPct >= 0.8) highlights.push({ type: "destaque", title: "Consistência no treino", content: `Você treinou em ${Math.round(treinoPct * 100)}% dos dias — excelente consistência.`, icon: "award", color: colors.success });
  else if (treinoPct < 0.4 && n >= 5) highlights.push({ type: "destaque", title: "Treino abaixo do esperado", content: `Apenas ${Math.round(treinoPct * 100)}% dos dias com treino. Vale revisar a rotina.`, icon: "alert-triangle", color: "#EF4444" });

  const sonoPct = daily.filter((c) => c.dormiu_7h === true).length / n;
  if (sonoPct < 0.5 && n >= 5) highlights.push({ type: "destaque", title: "Sono insuficiente", content: `Menos de 50% das noites com 7h de sono. O descanso impacta energia e performance.`, icon: "moon", color: "#8B5CF6" });
  else if (sonoPct >= 0.85) highlights.push({ type: "destaque", title: "Sono em dia", content: `Excelente: ${Math.round(sonoPct * 100)}% das noites com sono adequado.`, icon: "moon", color: colors.success });

  const ingPct = daily.filter((c) => c.praticou_ingles === true).length / n;
  if (ingPct >= 0.7) highlights.push({ type: "destaque", title: "Inglês consistente", content: `${Math.round(ingPct * 100)}% dos dias com prática de inglês — ótimo ritmo.`, icon: "globe", color: "#10B981" });

  const livroPct = daily.filter((c) => c.leu_livro === true).length / n;
  if (livroPct >= 0.7) highlights.push({ type: "destaque", title: "Leitura em dia", content: `Leu em ${Math.round(livroPct * 100)}% dos dias — hábito forte.`, icon: "book-open", color: colors.accent });

  const linkedinDays = daily.filter((c) => c.postou_linkedin === true).length;
  if (linkedinDays > 0) highlights.push({ type: "destaque", title: "Presença no LinkedIn", content: `${linkedinDays} post${linkedinDays > 1 ? "s" : ""} publicado${linkedinDays > 1 ? "s" : ""} no período.`, icon: "linkedin", color: "#0A66C2" });

  return highlights;
}

function QualitativoTab({ colors }: { colors: typeof Colors.light }) {
  const [period, setPeriod] = useState<Period>("7d");
  const [customRange, setCustomRange] = useState<DateRange | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [energiaMedia, setEnergiaMedia] = useState<number | null>(null);
  const [reflexoes, setReflexoes] = useState<Reflexao[]>([]);
  const [highlights, setHighlights] = useState<QualInsight[]>([]);
  const [rangeLabel, setRangeLabel] = useState("");

  const load = useCallback(async (range: DateRange) => {
    setLoading(true);
    const [ckRes, rfRes] = await Promise.all([
      supabase
        .from("checkins")
        .select("*")
        .gte("data", range.from)
        .lte("data", range.to)
        .order("data", { ascending: true }),
      supabase
        .from("reflexoes")
        .select("*")
        .eq("tipo", "feedback_ia")
        .gte("data", range.from)
        .lte("data", range.to)
        .order("data", { ascending: false })
        .limit(10),
    ]);

    const rows = (ckRes.data ?? []) as FullCheckin[];
    const daily = rows.filter((r) => !isMonthlyRow(r));
    const energyVals = daily.map((c) => c.energia_trabalho).filter((v): v is number => v != null);
    setEnergiaMedia(energyVals.length > 0 ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10 : null);
    setHighlights(computeHighlights(daily, colors));
    setReflexoes((rfRes.data ?? []) as Reflexao[]);
    setLoading(false);
  }, [colors]);

  useEffect(() => {
    if (period === "Personalizado" && customRange) {
      setRangeLabel(`${formatDisplayDate(customRange.from)} – ${formatDisplayDate(customRange.to)}`);
      load(customRange);
    } else if (period !== "Personalizado") {
      const range = rangeFromPeriod(period as Exclude<Period, "Personalizado">);
      setRangeLabel("");
      load(range);
    }
  }, [period, customRange, load]);

  const energyColor = energiaMedia == null ? colors.textMuted : energiaMedia >= 7 ? colors.success : energiaMedia >= 5 ? colors.accent : "#EF4444";

  return (
    <>
      <PeriodBar
        period={period}
        onSelect={(p) => setPeriod(p)}
        onCustom={() => setShowPicker(true)}
        colors={colors}
      />
      <DateRangePicker
        visible={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={(range) => { setCustomRange(range); setPeriod("Personalizado"); setShowPicker(false); }}
        colors={colors}
      />
      <ScrollView contentContainerStyle={qualStyles.scroll} showsVerticalScrollIndicator={false}>
        {rangeLabel ? (
          <Text style={[qualStyles.rangeLabel, { color: colors.textMuted }]}>{rangeLabel}</Text>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Energia média */}
            <SectionLabel label="Energia no período" colors={colors} />
            <View style={[qualStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={qualStyles.cardHeader}>
                <View style={[qualStyles.iconWrap, { backgroundColor: energyColor + "1A" }]}>
                  <Feather name="zap" size={14} color={energyColor} />
                </View>
                <Text style={[qualStyles.cardTitle, { color: energyColor }]}>Energia média no trabalho</Text>
              </View>
              <Text style={[qualStyles.bigNum, { color: energyColor }]}>
                {energiaMedia != null ? `${energiaMedia}/10` : "—"}
              </Text>
              <Text style={[qualStyles.cardDesc, { color: colors.textMuted }]}>
                {energiaMedia == null
                  ? "Nenhum dado de energia nesse período."
                  : energiaMedia >= 7
                  ? "Nível de energia alto — ótimo ritmo de trabalho."
                  : energiaMedia >= 5
                  ? "Energia moderada — há espaço para melhorar o descanso."
                  : "Energia baixa — atenção ao sono, alimentação e estresse."}
              </Text>
            </View>

            {/* Destaques do período */}
            {highlights.length > 0 && (
              <>
                <SectionLabel label="Destaques do período" colors={colors} />
                {highlights.map((h, i) => (
                  <View key={i} style={[qualStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={qualStyles.cardHeader}>
                      <View style={[qualStyles.iconWrap, { backgroundColor: h.color + "1A" }]}>
                        <Feather name={h.icon} size={14} color={h.color} />
                      </View>
                      <Text style={[qualStyles.cardTitle, { color: h.color }]}>{h.title}</Text>
                    </View>
                    <Text style={[qualStyles.cardDesc, { color: colors.text }]}>{h.content}</Text>
                  </View>
                ))}
              </>
            )}

            {/* Síntese do Mentor */}
            {reflexoes.length > 0 && (
              <>
                <SectionLabel label="Síntese do Mentor IA" colors={colors} />
                {reflexoes.map((r) => {
                  const respostas = r.respostas as Record<string, string>;
                  const content = respostas?.feedback ?? JSON.stringify(r.respostas);
                  return (
                    <View key={r.id} style={[qualStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      <View style={qualStyles.cardHeader}>
                        <View style={[qualStyles.iconWrap, { backgroundColor: colors.tint + "1A" }]}>
                          <Feather name="cpu" size={14} color={colors.tint} />
                        </View>
                        <Text style={[qualStyles.cardTitle, { color: colors.tint }]}>Mentor Bússola</Text>
                        <Text style={[qualStyles.date, { color: colors.textMuted }]}>{formatDisplayDate(r.data)}</Text>
                      </View>
                      <Text style={[qualStyles.cardDesc, { color: colors.text }]}>{content}</Text>
                    </View>
                  );
                })}
              </>
            )}

            {highlights.length === 0 && reflexoes.length === 0 && energiaMedia == null && (
              <View style={qualStyles.empty}>
                <Feather name="book" size={32} color={colors.textMuted} />
                <Text style={[qualStyles.emptyTitle, { color: colors.textMuted }]}>Nenhum dado nesse período</Text>
                <Text style={[qualStyles.emptyDesc, { color: colors.textMuted }]}>
                  Salve check-ins e converse com o Mentor para ver insights aqui.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const qualStyles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40, gap: 10 },
  rangeLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 4 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconWrap: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", flex: 1 },
  bigNum: { fontSize: 36, fontFamily: "Inter_700Bold", letterSpacing: -1 },
  cardDesc: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 21 },
  date: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12, paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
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
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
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
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  content: { flex: 1 },
});
