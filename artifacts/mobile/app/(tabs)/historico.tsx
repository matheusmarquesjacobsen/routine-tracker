import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useFocusEffect, useRouter } from "expo-router";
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
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { supabase } from "@/lib/supabase";
import type { Checkin, Reflexao } from "@/lib/supabase";

type FeatherName = ComponentProps<typeof Feather>["name"];
type SubTab = "Quantitativo" | "Qualitativo";
type Period = "7d" | "30d" | "3m" | "Ano" | "Personalizado";

const PERIOD_DAYS: Record<Exclude<Period, "Personalizado">, number> = {
  "7d": 7, "30d": 30, "3m": 90, "Ano": 365,
};

const MONTH_LABELS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

type DateRange = { from: string; to: string };

// ── Date helpers ──────────────────────────────────────────────────────────────
function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function todayStr(): string { return toDateStr(new Date()); }

function dailyFrom(p: Exclude<Period, "Personalizado">): string {
  const d = new Date();
  d.setDate(d.getDate() - PERIOD_DAYS[p]);
  return toDateStr(d);
}

function monthlyFrom(p: Exclude<Period, "Personalizado">): string {
  if (p === "Ano") return "2026-01-01";
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  if (p === "3m") { month -= 2; if (month < 0) { month += 12; year -= 1; } }
  else if (p === "30d") { month -= 1; if (month < 0) { month += 12; year -= 1; } }
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

function shortMonthLabel(dateStr: string): string {
  return MONTH_LABELS[Number(dateStr.split("-")[1]) - 1] ?? "";
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

function formatCompact(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

function fmtCurrency(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// ── Single-month date picker modal ────────────────────────────────────────────
function DatePickerModal({
  visible, title, initialDate, onClose, onSelect, colors,
}: {
  visible: boolean; title: string; initialDate: string;
  onClose: () => void; onSelect: (d: string) => void; colors: typeof Colors.light;
}) {
  const today = new Date();
  const [year, setYear] = useState(() => Number(initialDate.split("-")[0]));
  const [month, setMonth] = useState(() => Number(initialDate.split("-")[1]) - 1);

  const DAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const goBack = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1);
  };
  const goForward = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={dpm.overlay} onPress={onClose} />
      <View style={[dpm.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[dpm.handle, { backgroundColor: colors.border }]} />
        <Text style={[dpm.title, { color: colors.text }]}>{title}</Text>

        <View style={dpm.navRow}>
          <TouchableOpacity onPress={goBack} style={dpm.navBtn}>
            <Feather name="chevron-left" size={20} color={colors.tint} />
          </TouchableOpacity>
          <Text style={[dpm.navLabel, { color: colors.text }]}>
            {MONTH_LABELS[month]} {year}
          </Text>
          <TouchableOpacity onPress={goForward} style={dpm.navBtn}>
            <Feather name="chevron-right" size={20} color={colors.tint} />
          </TouchableOpacity>
        </View>

        <View style={dpm.dayNames}>
          {DAYS.map((d, i) => (
            <View key={i} style={dpm.dayCell}>
              <Text style={[dpm.dayNameTxt, { color: colors.textMuted }]}>{d}</Text>
            </View>
          ))}
        </View>

        <View style={dpm.grid}>
          {cells.map((day, i) => {
            if (!day) return <View key={i} style={dpm.dayCell} />;
            const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const isToday = dateStr === toDateStr(today);
            return (
              <TouchableOpacity
                key={i}
                style={[dpm.dayCell, dpm.dayBtn, isToday && { backgroundColor: colors.tint + "22" }]}
                onPress={() => { onSelect(dateStr); onClose(); }}
              >
                <Text style={[dpm.dayTxt, { color: colors.text }, isToday && { color: colors.tint, fontFamily: "Inter_700Bold" }]}>{day}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity onPress={onClose} style={[dpm.cancelBtn, { borderTopColor: colors.border }]}>
          <Text style={[dpm.cancelTxt, { color: colors.textMuted }]}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}
const dpm = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, borderWidth: 1, borderBottomWidth: 0, gap: 16 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center" },
  title: { fontSize: 16, fontFamily: "Inter_700Bold", textAlign: "center" },
  navRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navBtn: { padding: 8 },
  navLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  dayNames: { flexDirection: "row" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: `${100 / 7}%` as `${number}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  dayBtn: { borderRadius: 20 },
  dayNameTxt: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  dayTxt: { fontSize: 14, fontFamily: "Inter_400Regular" },
  cancelBtn: { paddingVertical: 14, alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth },
  cancelTxt: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});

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

// ── Period bar + custom date UI ───────────────────────────────────────────────
function PeriodSelector({
  period, onSelect, customRange, onCustomRangeChange, colors,
}: {
  period: Period;
  onSelect: (p: Period) => void;
  customRange: DateRange;
  onCustomRangeChange: (r: DateRange) => void;
  colors: typeof Colors.light;
}) {
  const [pickerTarget, setPickerTarget] = useState<"from" | "to" | null>(null);
  const options: Period[] = ["7d", "30d", "3m", "Ano", "Personalizado"];

  return (
    <View>
      <View style={pillSt.row}>
        {options.map((p) => {
          const active = period === p;
          return (
            <TouchableOpacity
              key={p}
              onPress={() => onSelect(p)}
              style={[pillSt.pill, { backgroundColor: active ? colors.tint : colors.surface, borderColor: active ? colors.tint : colors.border }]}
            >
              <Text style={[pillSt.label, { color: active ? "#fff" : colors.textMuted }]}>
                {p === "Personalizado" ? "Personalizado" : p}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {period === "Personalizado" && (
        <View style={[pillSt.customRow, { borderColor: colors.border }]}>
          <TouchableOpacity
            style={[pillSt.dateChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setPickerTarget("from")}
          >
            <Feather name="calendar" size={13} color={colors.tint} />
            <Text style={[pillSt.dateChipTxt, { color: colors.text }]}>De: {formatCompact(customRange.from)}</Text>
          </TouchableOpacity>
          <Text style={[pillSt.arrow, { color: colors.textMuted }]}>→</Text>
          <TouchableOpacity
            style={[pillSt.dateChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setPickerTarget("to")}
          >
            <Feather name="calendar" size={13} color={colors.tint} />
            <Text style={[pillSt.dateChipTxt, { color: colors.text }]}>Até: {formatCompact(customRange.to)}</Text>
          </TouchableOpacity>
        </View>
      )}

      <DatePickerModal
        visible={pickerTarget === "from"}
        title="Data inicial"
        initialDate={customRange.from}
        onClose={() => setPickerTarget(null)}
        onSelect={(d) => onCustomRangeChange({ ...customRange, from: d })}
        colors={colors}
      />
      <DatePickerModal
        visible={pickerTarget === "to"}
        title="Data final"
        initialDate={customRange.to}
        onClose={() => setPickerTarget(null)}
        onSelect={(d) => onCustomRangeChange({ ...customRange, to: d })}
        colors={colors}
      />
    </View>
  );
}
const pillSt = StyleSheet.create({
  row: { flexDirection: "row", gap: 6, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, flexWrap: "nowrap" },
  pill: { height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  customRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 8, paddingTop: 4 },
  dateChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  dateChipTxt: { fontSize: 13, fontFamily: "Inter_500Medium" },
  arrow: { fontSize: 16 },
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

// ── Chart card ────────────────────────────────────────────────────────────────
function ChartCard({ title, subtitle, children, colors, onPress }: {
  title: string; subtitle?: string; children: React.ReactNode; colors: typeof Colors.light; onPress?: () => void;
}) {
  const inner = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[chartSt.title, { color: colors.text, flex: 1 }]}>{title}</Text>
        {onPress ? <Feather name="chevron-right" size={16} color={colors.textMuted} /> : null}
      </View>
      {subtitle ? <Text style={[chartSt.sub, { color: colors.textMuted }]}>{subtitle}</Text> : null}
      {children}
    </>
  );
  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={[chartSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {inner}
      </TouchableOpacity>
    );
  }
  return (
    <View style={[chartSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {inner}
    </View>
  );
}
const chartSt = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1, marginBottom: 10 },
  title: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  sub: { fontSize: 11, fontFamily: "Inter_400Regular" },
});

// ── Bar chart (SVG) ───────────────────────────────────────────────────────────
type ChartPoint = { label: string; value: number };

function BarChart({ data, color, colors }: { data: ChartPoint[]; color: string; colors: typeof Colors.light }) {
  const { width: screenW } = useWindowDimensions();
  const W = screenW - 64;
  const H = 130;
  const PAD = { top: 22, bottom: 24, left: 4, right: 4 };
  const maxVal = Math.max(...data.map((d) => d.value), 1);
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
                {d.value}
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

// ── Line chart (SVG) ──────────────────────────────────────────────────────────
function LineChart({ data, color, colors }: { data: ChartPoint[]; color: string; colors: typeof Colors.light }) {
  const { width: screenW } = useWindowDimensions();
  const W = screenW - 64;
  const H = 120;
  const PAD = { top: 20, bottom: 24, left: 8, right: 8 };
  const n = data.length;
  if (n === 0) return <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>Sem dados</Text>;
  if (n === 1) return (
    <View style={{ alignItems: "center", paddingVertical: 8 }}>
      <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text }}>{data[0].value}%</Text>
      <Text style={{ fontSize: 11, fontFamily: "Inter_400Regular", color: colors.textMuted }}>{data[0].label}</Text>
    </View>
  );
  const maxVal = Math.max(...data.map((d) => d.value));
  const minVal = Math.min(...data.map((d) => d.value));
  const range = maxVal === minVal ? 1 : maxVal - minVal;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const pts = data.map((d, i) => ({
    x: PAD.left + (i / (n - 1)) * chartW,
    y: PAD.top + chartH - ((d.value - minVal) / range) * chartH,
  }));
  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <Svg width={W} height={H}>
      <Path
        d={`M${pts[0].x},${PAD.top + chartH} ${pts.map((p) => `L${p.x},${p.y}`).join(" ")} L${pts[pts.length - 1].x},${PAD.top + chartH} Z`}
        fill={color + "22"}
      />
      <Polyline points={polyline} fill="none" stroke={color as string} strokeWidth="2" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <G key={i}>
          <Circle cx={p.x} cy={p.y} r={4} fill={color as string} />
          <SvgText x={p.x} y={p.y - 8} textAnchor="middle" fontSize="10" fill={colors.text as string}>
            {data[i].value}
          </SvgText>
          <SvgText x={p.x} y={H - 4} textAnchor="middle" fontSize="10" fill={colors.textMuted as string}>
            {data[i].label}
          </SvgText>
        </G>
      ))}
    </Svg>
  );
}

// ── Monthly checkin row type (correct column names) ───────────────────────────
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

// ── Calc daily metrics ────────────────────────────────────────────────────────
type DailyMetrics = {
  totalCheckins: number;
  diasTreinados: number;
  pctRefeicoes: number;
  pctSono7h: number;
  postsLinkedIn: number;
  diasLivro: number;
  diasIngles: number;
};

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
function QuantitativoTab({
  period, customRange, colors,
}: {
  period: Period; customRange: DateRange; colors: typeof Colors.light;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState<DailyMetrics | null>(null);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyCheckinRow[]>([]);

  const getRange = (): DateRange => {
    if (period === "Personalizado") return customRange;
    return { from: dailyFrom(period as Exclude<Period, "Personalizado">), to: todayStr() };
  };

  const getMonthlyFrom = (): string => {
    if (period === "Personalizado") return customRange.from.substring(0, 8) + "01";
    return monthlyFrom(period as Exclude<Period, "Personalizado">);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const range = getRange();
    const mFrom = getMonthlyFrom();
    const today = todayStr();

    // ── Debug: log exact date ranges ─────────────────────────────────────────
    console.log("[Histórico] period:", period);
    console.log("[Histórico] daily range:", range.from, "→", range.to);
    console.log("[Histórico] monthly range:", mFrom, "→", today);

    // ── Debug: log exact select used ─────────────────────────────────────────
    const SELECT_FIELDS = "id, data, valor_guardado_mes, saldo_total_atual, bf_atual, livros_total_ano, seguidores_linkedin_mes, impressoes_mes, qual_projeto_avancos, trabalhou_projeto";
    console.log("[Histórico] monthly select:", SELECT_FIELDS);
    console.log("[Histórico] monthly filters: gte(data,", mFrom, ") lte(data,", today, ") — client-side filter: endsWith('-01')");

    const [ckRes, mRes] = await Promise.all([
      supabase.from("checkins").select("*").gte("data", range.from).lte("data", range.to).order("data", { ascending: true }),
      // NOTE: .like("data","%-01") is intentionally removed — PostgreSQL `date`
      // columns don't support LIKE without an explicit text cast; PostgREST
      // silently returns 0 rows. We fetch the full range and filter client-side.
      supabase
        .from("checkins")
        .select(SELECT_FIELDS)
        .gte("data", mFrom)
        .lte("data", today)
        .order("data", { ascending: true }),
    ]);

    if (mRes.error) { console.warn("[Histórico] monthly query error:", mRes.error.message); }

    // Client-side filter: keep only month-start records (YYYY-MM-01)
    const rawMonthly = (mRes.data ?? []) as MonthlyCheckinRow[];
    const filtered = rawMonthly.filter((r) => r.data.endsWith("-01"));

    // ── Debug: raw rows before mapping ───────────────────────────────────────
    console.log("[Histórico] raw monthly rows from Supabase:", JSON.stringify(rawMonthly));
    console.log("[Histórico] monthly rows after endsWith(-01) filter:", JSON.stringify(filtered));

    setDaily(calcDailyMetrics((ckRes.data ?? []) as Checkin[]));
    setMonthlyRows(filtered);
    setLoading(false);
  }, [period, customRange]);

  // Reload when period/customRange change (screen already focused)
  useEffect(() => { load(); }, [load]);

  // Reload when the Histórico tab regains focus after navigating away
  // Wrapped in a sync callback so useFocusEffect doesn't log a Promise warning
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // ── 1. Dinheiro guardado no período (SUM) ────────────────────────────────
  const guardadoRows = monthlyRows.filter((r) => r.valor_guardado_mes != null);
  const totalGuardado = guardadoRows.reduce((s, r) => s + r.valor_guardado_mes!, 0);
  const guardadoData: ChartPoint[] = guardadoRows.map((r) => ({ label: shortMonthLabel(r.data), value: r.valor_guardado_mes! }));

  // ── 2. Saldo total atual (most recent non-null) ──────────────────────────
  const latestSaldo = [...monthlyRows].reverse().find((r) => r.saldo_total_atual != null)?.saldo_total_atual ?? null;

  // ── 3. BF atual (most recent + delta earliest→latest) ───────────────────
  const bfRows = monthlyRows.filter((r) => r.bf_atual != null);
  const latestBf = bfRows.length > 0 ? bfRows[bfRows.length - 1].bf_atual! : null;
  const deltaBf = bfRows.length >= 2 ? bfRows[bfRows.length - 1].bf_atual! - bfRows[0].bf_atual! : null;
  const bfData: ChartPoint[] = bfRows.map((r) => ({ label: shortMonthLabel(r.data), value: r.bf_atual! }));

  // ── 4. Livros (latest livros_total_ano in period) ────────────────────────
  const livrosRows = monthlyRows.filter((r) => r.livros_total_ano != null);
  const livrosTotalAno = livrosRows.length > 0 ? livrosRows[livrosRows.length - 1].livros_total_ano : null;

  // ── 5. Seguidores LinkedIn (most recent + delta) ─────────────────────────
  const segRows = monthlyRows.filter((r) => r.seguidores_linkedin_mes != null);
  const latestSeg = segRows.length > 0 ? segRows[segRows.length - 1].seguidores_linkedin_mes! : null;
  const deltaSeg = segRows.length >= 2 ? segRows[segRows.length - 1].seguidores_linkedin_mes! - segRows[0].seguidores_linkedin_mes! : null;
  const segData: ChartPoint[] = segRows.map((r) => ({ label: shortMonthLabel(r.data), value: r.seguidores_linkedin_mes! }));

  // ── 6. Impressões LinkedIn (most recent + delta) ─────────────────────────
  const impRows = monthlyRows.filter((r) => r.impressoes_mes != null);
  const latestImp = impRows.length > 0 ? impRows[impRows.length - 1].impressoes_mes! : null;
  const deltaImp = impRows.length >= 2 ? impRows[impRows.length - 1].impressoes_mes! - impRows[0].impressoes_mes! : null;
  const impData: ChartPoint[] = impRows.map((r) => ({ label: shortMonthLabel(r.data), value: r.impressoes_mes! }));

  // ── 7. Projetos trabalhados ──────────────────────────────────────────────
  // Use the full qual_projeto_avancos text — do NOT split on "." or "," since
  // project names and descriptions naturally contain those characters (e.g. "v1.2").
  const projetos = monthlyRows
    .filter((r) => r.trabalhou_projeto === true && r.qual_projeto_avancos?.trim())
    .map((r) => r.qual_projeto_avancos!.trim())
    .filter(Boolean);
  const uniqueProjetos = Array.from(new Set(projetos));

  const hasMonthlyData = monthlyRows.some((r) =>
    r.valor_guardado_mes != null || r.saldo_total_atual != null || r.bf_atual != null ||
    r.livros_total_ano != null || r.seguidores_linkedin_mes != null || r.impressoes_mes != null
  ) || uniqueProjetos.length > 0;

  // ── Debug: mapped metrics object ─────────────────────────────────────────
  console.log("[Histórico] mapped monthly metrics:", JSON.stringify({
    monthlyRowCount: monthlyRows.length,
    totalGuardado, latestSaldo,
    latestBf, deltaBf,
    livrosTotalAno,
    latestSeg, deltaSeg,
    latestImp, deltaImp,
    uniqueProjetos,
    hasMonthlyData,
  }));

  return (
    <ScrollView contentContainerStyle={qtSt.scroll} showsVerticalScrollIndicator={false}>
      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <>
          <SectionLabel label="Métricas diárias" colors={colors} />
          {!daily || daily.totalCheckins === 0 ? (
            <View style={qtSt.empty}>
              <Feather name="bar-chart-2" size={28} color={colors.textMuted} />
              <Text style={[qtSt.emptyTxt, { color: colors.textMuted }]}>Nenhum check-in diário nesse período</Text>
            </View>
          ) : (
            <>
              <Text style={[qtSt.sub, { color: colors.textMuted }]}>{daily.totalCheckins} check-in{daily.totalCheckins !== 1 ? "s" : ""}</Text>
              <View style={qtSt.grid}>
                <MetricCard icon="activity"   label="Dias treinados"           value={String(daily.diasTreinados)}  color={colors.tint}    colors={colors} />
                <MetricCard icon="percent"    label="Refeições na dieta"        value={String(daily.pctRefeicoes)}   unit="%" color={colors.success} colors={colors} />
                <MetricCard icon="moon"       label="Noites com 7h sono"        value={String(daily.pctSono7h)}      unit="%" color="#8B5CF6" colors={colors} />
                <MetricCard icon="linkedin"   label="Posts no LinkedIn"          value={String(daily.postsLinkedIn)}  color="#0A66C2" colors={colors} />
                <MetricCard icon="book-open"  label="Dias lendo livro"           value={String(daily.diasLivro)}      color={colors.accent} colors={colors} />
                <MetricCard icon="globe"      label="Dias praticando inglês"     value={String(daily.diasIngles)}     color="#10B981" colors={colors} />
              </View>
            </>
          )}

          <SectionLabel label="Métricas mensais" colors={colors} />
          {!hasMonthlyData ? (
            <View style={qtSt.empty}>
              <Feather name="calendar" size={28} color={colors.textMuted} />
              <Text style={[qtSt.emptyTxt, { color: colors.textMuted }]}>Sem dados para este período</Text>
              <Text style={[{ fontSize: 12, fontFamily: "Inter_400Regular", color: colors.textMuted, textAlign: "center" }]}>
                Preencha o check-in mensal para ver estas métricas
              </Text>
            </View>
          ) : (
            <>
              {/* 1. Dinheiro guardado no período (SUM) */}
              {guardadoRows.length > 0 && (
                <ChartCard
                  title="Dinheiro guardado no período"
                  subtitle={guardadoRows.length > 1 ? `Total: R$ ${fmtCurrency(totalGuardado)}` : undefined}
                  colors={colors}
                  onPress={() => router.push("/evolucao-financeira")}
                >
                  {guardadoData.length > 1 ? (
                    <BarChart data={guardadoData} color={colors.success} colors={colors} />
                  ) : (
                    <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                      R$ {fmtCurrency(totalGuardado)}
                    </Text>
                  )}
                </ChartCard>
              )}
              {/* 2. Saldo total atual (most recent) */}
              {latestSaldo != null && (
                <ChartCard title="Saldo total atual" subtitle="Valor mais recente no período" colors={colors} onPress={() => router.push("/evolucao-financeira")}>
                  <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                    R$ {fmtCurrency(latestSaldo)}
                  </Text>
                </ChartCard>
              )}
              {/* 3. BF atual (most recent + delta) */}
              {latestBf != null && (
                <ChartCard
                  title="Gordura corporal (BF%)"
                  subtitle={deltaBf != null ? `Variação no período: ${deltaBf > 0 ? "+" : ""}${deltaBf.toFixed(1)}%` : undefined}
                  colors={colors}
                >
                  {bfData.length > 1 ? (
                    <LineChart data={bfData} color="#EF4444" colors={colors} />
                  ) : (
                    <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                      {latestBf}%
                    </Text>
                  )}
                </ChartCard>
              )}
              {/* 4. Livros (latest livros_total_ano) */}
              {livrosTotalAno != null && (
                <ChartCard title="Livros lidos no ano" subtitle={`Total acumulado: ${livrosTotalAno} livro${livrosTotalAno !== 1 ? "s" : ""}`} colors={colors}>
                  <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                    {livrosTotalAno} livro{livrosTotalAno !== 1 ? "s" : ""}
                  </Text>
                </ChartCard>
              )}
              {/* 5. Seguidores LinkedIn (most recent + delta) */}
              {latestSeg != null && (
                <ChartCard
                  title="Seguidores LinkedIn"
                  subtitle={deltaSeg != null ? `Variação no período: ${deltaSeg > 0 ? "+" : ""}${deltaSeg}` : undefined}
                  colors={colors}
                >
                  {segData.length > 1 ? (
                    <LineChart data={segData} color="#0A66C2" colors={colors} />
                  ) : (
                    <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                      {latestSeg.toLocaleString("pt-BR")}
                    </Text>
                  )}
                </ChartCard>
              )}
              {/* 6. Impressões LinkedIn (most recent + delta) */}
              {latestImp != null && (
                <ChartCard
                  title="Impressões LinkedIn"
                  subtitle={deltaImp != null ? `Variação no período: ${deltaImp > 0 ? "+" : ""}${deltaImp.toLocaleString("pt-BR")}` : undefined}
                  colors={colors}
                >
                  {impData.length > 1 ? (
                    <LineChart data={impData} color="#0A66C2" colors={colors} />
                  ) : (
                    <Text style={{ fontSize: 28, fontFamily: "Inter_700Bold", color: colors.text, marginTop: 4 }}>
                      {latestImp.toLocaleString("pt-BR")}
                    </Text>
                  )}
                </ChartCard>
              )}
              {/* 7. Projetos trabalhados */}
              {uniqueProjetos.length > 0 && (
                <ChartCard
                  title="Projetos trabalhados"
                  subtitle={`${uniqueProjetos.length} projeto${uniqueProjetos.length !== 1 ? "s" : ""} no período`}
                  colors={colors}
                >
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
  );
}
const qtSt = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120 },
  sub: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 20 },
  emptyTxt: { fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "center" },
  projetoRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  projetoTxt: { fontSize: 14, fontFamily: "Inter_500Medium" },
});

// ── Qualitativo tab ───────────────────────────────────────────────────────────
type FeedEntry = { id: string; date: string; content: string };

function QualitativoTab({
  period, customRange, colors,
}: {
  period: Period; customRange: DateRange; colors: typeof Colors.light;
}) {
  const [loading, setLoading] = useState(true);
  const [energiaMedia, setEnergiaMedia] = useState<number | null>(null);
  const [entries, setEntries] = useState<FeedEntry[]>([]);

  const getRange = (): DateRange => {
    if (period === "Personalizado") return customRange;
    return { from: dailyFrom(period as Exclude<Period, "Personalizado">), to: todayStr() };
  };

  const load = useCallback(async () => {
    setLoading(true);
    const range = getRange();

    const [ckRes, rfRes] = await Promise.all([
      supabase.from("checkins").select("id, data, energia_trabalho").gte("data", range.from).lte("data", range.to),
      supabase
        .from("reflexoes")
        .select("*")
        .eq("tipo", "feedback_ia")
        .gte("data", range.from)
        .lte("data", range.to)
        .order("data", { ascending: false })
        .limit(30),
    ]);

    type CkRow = { id: string; data: string; energia_trabalho: number | null };
    const ckRows = (ckRes.data ?? []) as CkRow[];
    const rfRows = (rfRes.data ?? []) as Reflexao[];

    const energyVals = ckRows.map((c) => c.energia_trabalho).filter((v): v is number => v != null);
    setEnergiaMedia(energyVals.length > 0 ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10 : null);

    const feed: FeedEntry[] = rfRows
      .map((r) => {
        const respostas = r.respostas as Record<string, string>;
        const content = respostas?.feedback ?? Object.values(respostas ?? {}).filter(Boolean).join("\n\n");
        if (!content) return null;
        return { id: `r-${r.id}`, date: r.data, content };
      })
      .filter((e): e is FeedEntry => e !== null);

    setEntries(feed);
    setLoading(false);
  }, [period, customRange]);

  useEffect(() => { load(); }, [load]);

  const energyColor = energiaMedia == null ? colors.textMuted
    : energiaMedia >= 7 ? colors.success
    : energiaMedia >= 5 ? colors.accent
    : "#EF4444";

  return (
    <ScrollView contentContainerStyle={qlSt.scroll} showsVerticalScrollIndicator={false}>
      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <>
          {/* Energia média card */}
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

          {/* AI mentor feed — feedback_ia only */}
          {entries.length === 0 ? (
            <View style={qlSt.empty}>
              <Feather name="cpu" size={28} color={colors.textMuted} />
              <Text style={[qlSt.emptyTitle, { color: colors.textMuted }]}>Nenhum feedback do Mentor</Text>
              <Text style={[qlSt.emptyDesc, { color: colors.textMuted }]}>
                Converse com o Mentor IA para receber análises e insights aqui.
              </Text>
            </View>
          ) : (
            entries.map((e) => (
              <View key={e.id} style={[qlSt.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={qlSt.cardHeader}>
                  <View style={[qlSt.iconWrap, { backgroundColor: colors.tint + "1A" }]}>
                    <Feather name="cpu" size={13} color={colors.tint} />
                  </View>
                  <Text style={[qlSt.cardType, { color: colors.tint }]}>Mentor Bússola</Text>
                  <Text style={[qlSt.date, { color: colors.textMuted }]}>{formatDisplayDate(e.date)}</Text>
                </View>
                <Text style={[qlSt.cardContent, { color: colors.text }]}>{e.content}</Text>
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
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
  const isWeb = Platform.OS === "web";
  const [activeTab, setActiveTab] = useState<SubTab>("Quantitativo");
  const [period, setPeriod] = useState<Period>("7d");
  const [customRange, setCustomRange] = useState<DateRange>({
    from: "2026-01-01",
    to: todayStr(),
  });

  return (
    <View style={[scSt.container, { backgroundColor: colors.background }]}>
      <View style={[scSt.header, { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <Text style={[scSt.title, { color: colors.text }]}>Histórico</Text>
      </View>
      <SubTabBar tabs={["Quantitativo", "Qualitativo"] as SubTab[]} active={activeTab} onSelect={setActiveTab} colors={colors} />
      <PeriodSelector
        period={period}
        onSelect={setPeriod}
        customRange={customRange}
        onCustomRangeChange={setCustomRange}
        colors={colors}
      />
      <View style={scSt.content}>
        {activeTab === "Quantitativo" ? (
          <QuantitativoTab period={period} customRange={customRange} colors={colors} />
        ) : (
          <QualitativoTab period={period} customRange={customRange} colors={colors} />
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
