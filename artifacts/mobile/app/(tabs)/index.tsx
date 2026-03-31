import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  ActivityIndicator,
} from "react-native";
import Slider from "@react-native-community/slider";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { useCheckin } from "@/context/CheckinContext";
import { generateCheckinFeedback, fetchLast30DaysCheckins } from "@/lib/ai";
import { supabase } from "@/lib/supabase";
import { setupNotifications } from "@/lib/notifications";

type FeatherName = ComponentProps<typeof Feather>["name"];
type CheckinTab = "Diário" | "Mensal";

function localTodayLabel(): string {
  const d = new Date();
  const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${weekdays[d.getDay()]}, ${d.getDate()} de ${months[d.getMonth()]}`;
}

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

// ── Sub-tab bar (same pattern as Histórico) ──────────────────────────────────
function SubTabBar({
  tabs, active, onSelect, colors,
}: {
  tabs: CheckinTab[];
  active: CheckinTab;
  onSelect: (t: CheckinTab) => void;
  colors: typeof Colors.light;
}) {
  return (
    <View style={[stb.bar, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
      {tabs.map((t) => (
        <TouchableOpacity
          key={t}
          onPress={() => onSelect(t)}
          style={[stb.tab, active === t && { borderBottomColor: colors.tint, borderBottomWidth: 2 }]}
        >
          <Text style={[stb.label, { color: active === t ? colors.tint : colors.textMuted }]}>{t}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
const stb = StyleSheet.create({
  bar: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, marginBottom: -StyleSheet.hairlineWidth },
  label: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

// ── Shared UI components ──────────────────────────────────────────────────────

function SectionHeader({ label, icon, colors }: { label: string; icon: FeatherName; colors: typeof Colors.light }) {
  return (
    <View style={[sh.header, { borderBottomColor: colors.border }]}>
      <View style={[sh.iconWrap, { backgroundColor: colors.tint + "1A" }]}>
        <Feather name={icon} size={14} color={colors.tint} />
      </View>
      <Text style={[sh.label, { color: colors.tint }]}>{label}</Text>
    </View>
  );
}
const sh = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14, marginHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 4 },
  iconWrap: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontFamily: "Inter_700Bold", letterSpacing: 1.2, textTransform: "uppercase" },
});

function BoolToggle({ label, value, onChange, colors }: { label: string; value: boolean | null; onChange: (v: boolean | null) => void; colors: typeof Colors.light }) {
  const checked = value === true;
  return (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onChange(checked ? null : true); }} style={bt.row} activeOpacity={0.7}>
      <View style={[bt.circle, checked ? { backgroundColor: colors.success, borderColor: colors.success } : { backgroundColor: "transparent", borderColor: colors.border }]}>
        {checked && <Feather name="check" size={14} color="#fff" />}
      </View>
      <Text style={[bt.label, { color: colors.text }]} numberOfLines={2}>{label}</Text>
    </TouchableOpacity>
  );
}
const bt = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  circle: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  label: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium", lineHeight: 20 },
});

function CollapsibleAlimentacao({ form, setField, colors }: { form: ReturnType<typeof useCheckin>["form"]; setField: ReturnType<typeof useCheckin>["setField"]; colors: typeof Colors.light }) {
  const [open, setOpen] = useState(false);
  const meals = [form.pre_treino_dieta, form.cafe_dieta, form.almoco_dieta, form.lanche_dieta, form.janta_dieta];
  const totalSim = meals.filter((v) => v === true).length;
  const answered = meals.some((v) => v !== null);
  return (
    <View>
      <TouchableOpacity
        onPress={() => { Haptics.selectionAsync(); setOpen(!open); }}
        style={[ca.header, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <View style={ca.left}>
          <Text style={ca.emoji}>🍽</Text>
          <Text style={[ca.title, { color: colors.text }]}>Alimentação</Text>
        </View>
        <View style={ca.right}>
          {answered && <View style={[ca.badge, { backgroundColor: colors.success + "22" }]}><Text style={[ca.badgeTxt, { color: colors.success }]}>{totalSim}/5</Text></View>}
          <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} />
        </View>
      </TouchableOpacity>
      {open && (
        <View style={[ca.body, { backgroundColor: colors.surfaceSecondary }]}>
          <BoolToggle label="Pré-treino dentro da dieta?" value={form.pre_treino_dieta} onChange={(v) => setField("pre_treino_dieta", v)} colors={colors} />
          <BoolToggle label="Café da manhã dentro da dieta?" value={form.cafe_dieta} onChange={(v) => setField("cafe_dieta", v)} colors={colors} />
          <BoolToggle label="Almoço dentro da dieta?" value={form.almoco_dieta} onChange={(v) => setField("almoco_dieta", v)} colors={colors} />
          <BoolToggle label="Lanche da tarde dentro da dieta?" value={form.lanche_dieta} onChange={(v) => setField("lanche_dieta", v)} colors={colors} />
          <BoolToggle label="Janta dentro da dieta?" value={form.janta_dieta} onChange={(v) => setField("janta_dieta", v)} colors={colors} />
        </View>
      )}
    </View>
  );
}
const ca = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, marginHorizontal: 16, borderRadius: 10, borderWidth: 1, marginVertical: 4 },
  left: { flexDirection: "row", alignItems: "center", gap: 8 },
  emoji: { fontSize: 15 },
  right: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 14, fontFamily: "Inter_500Medium" },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeTxt: { fontSize: 12, fontFamily: "Inter_700Bold" },
  body: { marginHorizontal: 16, borderRadius: 10, marginBottom: 4, overflow: "hidden" },
});

function EnergiaSlider({ value, onChange, colors }: { value: number; onChange: (v: number) => void; colors: typeof Colors.light }) {
  const energyColor = value >= 8 ? colors.success : colors.tint;
  return (
    <View style={sl.container}>
      <View style={sl.row}>
        <Text style={[sl.label, { color: colors.text }]}>Nível de energia no trabalho</Text>
        <View style={[sl.badge, { backgroundColor: energyColor + "22" }]}>
          <Text style={[sl.val, { color: energyColor }]}>{value}</Text>
        </View>
      </View>
      <Slider
        style={sl.slider}
        minimumValue={1}
        maximumValue={10}
        step={1}
        value={value}
        onValueChange={(v) => onChange(Math.round(v))}
        minimumTrackTintColor={colors.tint}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.tint}
      />
      <View style={sl.labels}>
        <Text style={[sl.minLbl, { color: colors.textMuted }]}>1 — Baixo</Text>
        <Text style={[sl.maxLbl, { color: colors.textMuted }]}>10 — Alto</Text>
      </View>
    </View>
  );
}
const sl = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  label: { fontSize: 14, fontFamily: "Inter_500Medium", flex: 1 },
  badge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, minWidth: 40, alignItems: "center" },
  val: { fontSize: 16, fontFamily: "Inter_700Bold" },
  slider: { width: "100%", height: 40 },
  labels: { flexDirection: "row", justifyContent: "space-between", marginTop: -8 },
  minLbl: { fontSize: 11, fontFamily: "Inter_400Regular" },
  maxLbl: { fontSize: 11, fontFamily: "Inter_400Regular" },
});

function TextRow({ label, value, onChange, placeholder, multiline, keyboardType, colors }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; multiline?: boolean; keyboardType?: "default" | "numeric" | "decimal-pad" | "number-pad";
  colors: typeof Colors.light;
}) {
  return (
    <View style={tr.container}>
      <Text style={[tr.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? ""}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        keyboardType={keyboardType ?? "default"}
        style={[tr.input, multiline && tr.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        textAlignVertical={multiline ? "top" : "center"}
      />
    </View>
  );
}
const tr = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 8 },
  label: { fontSize: 14, fontFamily: "Inter_500Medium", marginBottom: 6 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, fontFamily: "Inter_400Regular" },
  multiline: { minHeight: 80, lineHeight: 20 },
});

function Divider({ colors }: { colors: typeof Colors.light }) {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: 16 }} />;
}

function SaveButton({ onPress, loading, saved, label, colors }: {
  onPress: () => void; loading: boolean; saved: boolean; label: string; colors: typeof Colors.light;
}) {
  return (
    <TouchableOpacity onPress={onPress} disabled={loading} style={[sv.btn, { backgroundColor: colors.tint }]}>
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          <Feather name={saved ? "check-circle" : "save"} size={18} color="#fff" />
          <Text style={sv.txt}>{saved ? `Atualizar ${label}` : `Salvar ${label}`}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}
const sv = StyleSheet.create({
  btn: { marginHorizontal: 16, marginTop: 20, marginBottom: 8, borderRadius: 14, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  txt: { color: "#fff", fontSize: 16, fontFamily: "Inter_700Bold" },
});

// ── Monthly check-in form type ────────────────────────────────────────────────
type MonthlyForm = {
  poupanca_mes: number | null;
  saldo_total: number | null;
  realizou_consulta: boolean | null;
  tratamento_estomago: boolean | null;
  trabalhou_projeto: boolean | null;
  qual_projeto: string | null;
  bf_atual: number | null;
  livros_mes: number | null;
  linkedin_seguidores: number | null;
  linkedin_impressoes: number | null;
};

const defaultMonthly = (): MonthlyForm => ({
  poupanca_mes: null,
  saldo_total: null,
  realizou_consulta: null,
  tratamento_estomago: null,
  trabalhou_projeto: null,
  qual_projeto: null,
  bf_atual: null,
  livros_mes: null,
  linkedin_seguidores: null,
  linkedin_impressoes: null,
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function CheckinScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const { form, setField, isSaving, savedToday, error, save } = useCheckin();
  const isWeb = Platform.OS === "web";

  const [tab, setTab] = useState<CheckinTab>("Diário");

  const [monthly, setMonthly] = useState<MonthlyForm>(defaultMonthly());
  const [monthlyId, setMonthlyId] = useState<string | null>(null);
  const [isSavingMonthly, setIsSavingMonthly] = useState(false);
  const [savedMonthly, setSavedMonthly] = useState(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);

  const setM = <K extends keyof MonthlyForm>(key: K, val: MonthlyForm[K]) =>
    setMonthly((prev) => ({ ...prev, [key]: val }));

  // Load monthly data and schedule notifications
  useEffect(() => {
    setupNotifications().catch(() => {});

    const loadMonthly = async () => {
      const key = currentMonthKey();
      const { data } = await supabase.from("checkins").select("*").eq("data", key).maybeSingle();
      if (data) {
        setMonthly({
          poupanca_mes: data.poupanca_mes ?? null,
          saldo_total: data.saldo_total ?? null,
          realizou_consulta: data.realizou_consulta ?? null,
          tratamento_estomago: data.tratamento_estomago ?? null,
          trabalhou_projeto: data.trabalhou_projeto ?? null,
          qual_projeto: data.qual_projeto ?? null,
          bf_atual: data.bf_atual ?? null,
          livros_mes: data.livros_mes ?? null,
          linkedin_seguidores: data.linkedin_seguidores ?? null,
          linkedin_impressoes: data.linkedin_impressoes ?? null,
        });
        setMonthlyId(data.id);
        setSavedMonthly(true);
      }
    };
    loadMonthly().catch(() => {});
  }, []);

  const handleSaveDaily = async () => {
    const result = await save();
    if (result.success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      fetchLast30DaysCheckins().then((recent) => {
        const checkin = { ...form, id: result.id ?? "", created_at: new Date().toISOString() };
        generateCheckinFeedback(checkin, recent).catch(() => {});
      }).catch(() => {});
    } else {
      Alert.alert("Erro ao salvar", error ?? "Tente novamente.");
    }
  };

  const handleSaveMonthly = async () => {
    setIsSavingMonthly(true);
    setMonthlyError(null);
    const key = currentMonthKey();
    const payload = { ...monthly, data: key };

    let savedId = monthlyId;
    if (monthlyId) {
      const { error: e } = await supabase.from("checkins").update(payload).eq("id", monthlyId);
      if (e) { setMonthlyError(e.message); setIsSavingMonthly(false); return; }
    } else {
      const { data, error: e } = await supabase.from("checkins").insert(payload).select().single();
      if (e) { setMonthlyError(e.message); setIsSavingMonthly(false); return; }
      savedId = data?.id ?? null;
      setMonthlyId(savedId);
    }

    // Accumulate livros_mes into metas total
    if (monthly.livros_mes != null && monthly.livros_mes > 0) {
      const { data: livrosMeta } = await supabase.from("metas").select("*").ilike("titulo", "%livro%").maybeSingle();
      const current = (livrosMeta as { valor_atual: number | null } | null)?.valor_atual ?? 0;
      const newTotal = current + monthly.livros_mes;
      if (livrosMeta) {
        await supabase.from("metas").update({ valor_atual: newTotal }).eq("id", (livrosMeta as { id: string }).id);
      } else {
        await supabase.from("metas").insert({ area: "conhecimento", titulo: "Livros 2026", tipo_resposta: "number", valor_alvo: 12, valor_atual: newTotal });
      }
    }

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSavedMonthly(true);
    setIsSavingMonthly(false);
  };

  return (
    <View style={[s.flex, { backgroundColor: colors.background }]}>
      {/* Fixed header */}
      <View style={[s.header, { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <View style={s.headerRow}>
          <View>
            <Text style={[s.dateText, { color: colors.textMuted }]}>{localTodayLabel()}</Text>
            <Text style={[s.screenTitle, { color: colors.text }]}>Check-in</Text>
          </View>
          {(tab === "Diário" ? savedToday : savedMonthly) && (
            <View style={[s.savedBadge, { backgroundColor: colors.success + "22" }]}>
              <Feather name="check-circle" size={14} color={colors.success} />
              <Text style={[s.savedText, { color: colors.success }]}>Salvo</Text>
            </View>
          )}
        </View>
      </View>

      {/* Sub-tab bar */}
      <SubTabBar
        tabs={["Diário", "Mensal"]}
        active={tab}
        onSelect={setTab}
        colors={colors}
      />

      {/* Scrollable content with keyboard avoidance */}
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 100 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {tab === "Diário" ? (
            <>
              <SectionHeader label="Fitness" icon="activity" colors={colors} />
              <BoolToggle label="Treinou hoje?" value={form.treinou} onChange={(v) => setField("treinou", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Dormiu 7h?" value={form.dormiu_7h} onChange={(v) => setField("dormiu_7h", v)} colors={colors} />
              <Divider colors={colors} />
              <View style={{ paddingVertical: 4 }}>
                <CollapsibleAlimentacao form={form} setField={setField} colors={colors} />
              </View>

              <SectionHeader label="Trabalho" icon="briefcase" colors={colors} />
              <EnergiaSlider value={form.energia_trabalho ?? 5} onChange={(v) => setField("energia_trabalho", v)} colors={colors} />
              <Divider colors={colors} />
              <TextRow
                label="Principal avanço do dia"
                value={form.avanco_dia ?? ""}
                onChange={(v) => setField("avanco_dia", v || null)}
                placeholder="O que foi conquistado hoje?"
                multiline
                colors={colors}
              />

              <SectionHeader label="Conhecimento" icon="book-open" colors={colors} />
              <BoolToggle label="Leu notícias hoje?" value={form.leu_noticias} onChange={(v) => setField("leu_noticias", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Leu 10 páginas do livro?" value={form.leu_10_paginas} onChange={(v) => setField("leu_10_paginas", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Praticou inglês hoje?" value={form.praticou_ingles} onChange={(v) => setField("praticou_ingles", v)} colors={colors} />

              <SectionHeader label="Marca Pessoal" icon="linkedin" colors={colors} />
              <BoolToggle label="Fez post no LinkedIn hoje?" value={form.post_linkedin} onChange={(v) => setField("post_linkedin", v)} colors={colors} />

              <SaveButton onPress={handleSaveDaily} loading={isSaving} saved={savedToday} label="check-in do dia" colors={colors} />
              {error != null && <Text style={[s.errText, { color: colors.danger }]}>{error}</Text>}
            </>
          ) : (
            <>
              <SectionHeader label="Financeiro" icon="dollar-sign" colors={colors} />
              <TextRow
                label="Quanto guardou esse mês? (R$)"
                value={monthly.poupanca_mes != null ? String(monthly.poupanca_mes) : ""}
                onChange={(v) => setM("poupanca_mes", v ? Number(v) : null)}
                placeholder="0,00"
                keyboardType="decimal-pad"
                colors={colors}
              />
              <Divider colors={colors} />
              <TextRow
                label="Saldo total atual (R$)"
                value={monthly.saldo_total != null ? String(monthly.saldo_total) : ""}
                onChange={(v) => setM("saldo_total", v ? Number(v) : null)}
                placeholder="0,00"
                keyboardType="decimal-pad"
                colors={colors}
              />

              <SectionHeader label="Saúde" icon="heart" colors={colors} />
              <BoolToggle label="Realizou consulta ou exame?" value={monthly.realizou_consulta} onChange={(v) => setM("realizou_consulta", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Tratamento do estômago em dia?" value={monthly.tratamento_estomago} onChange={(v) => setM("tratamento_estomago", v)} colors={colors} />

              <SectionHeader label="Projetos à Parte" icon="layers" colors={colors} />
              <BoolToggle label="Trabalhou em algum projeto?" value={monthly.trabalhou_projeto} onChange={(v) => setM("trabalhou_projeto", v)} colors={colors} />
              {monthly.trabalhou_projeto === true && (
                <>
                  <Divider colors={colors} />
                  <TextRow
                    label="Qual projeto e o que avançou?"
                    value={monthly.qual_projeto ?? ""}
                    onChange={(v) => setM("qual_projeto", v || null)}
                    placeholder="Descreva o projeto e o progresso..."
                    multiline
                    colors={colors}
                  />
                </>
              )}

              <SectionHeader label="Fitness — Métricas do mês" icon="activity" colors={colors} />
              <TextRow
                label="% de gordura atual (BF%)"
                value={monthly.bf_atual != null ? String(monthly.bf_atual) : ""}
                onChange={(v) => setM("bf_atual", v ? Number(v) : null)}
                placeholder="Ex: 14.5"
                keyboardType="decimal-pad"
                colors={colors}
              />
              <Divider colors={colors} />
              <TextRow
                label="Quantos livros você leu este mês?"
                value={monthly.livros_mes != null ? String(monthly.livros_mes) : ""}
                onChange={(v) => setM("livros_mes", v ? Number(v) : null)}
                placeholder="0"
                keyboardType="number-pad"
                colors={colors}
              />

              <SectionHeader label="Marca Pessoal — Métricas do mês" icon="bar-chart-2" colors={colors} />
              <TextRow
                label="Seguidores no LinkedIn (total atual)"
                value={monthly.linkedin_seguidores != null ? String(monthly.linkedin_seguidores) : ""}
                onChange={(v) => setM("linkedin_seguidores", v ? Number(v) : null)}
                placeholder="Ex: 1250"
                keyboardType="number-pad"
                colors={colors}
              />
              <Divider colors={colors} />
              <TextRow
                label="Impressões mensais no LinkedIn"
                value={monthly.linkedin_impressoes != null ? String(monthly.linkedin_impressoes) : ""}
                onChange={(v) => setM("linkedin_impressoes", v ? Number(v) : null)}
                placeholder="Ex: 4800"
                keyboardType="number-pad"
                colors={colors}
              />

              <SaveButton onPress={handleSaveMonthly} loading={isSavingMonthly} saved={savedMonthly} label="check-in do mês" colors={colors} />
              {monthlyError != null && <Text style={[s.errText, { color: colors.danger }]}>{monthlyError}</Text>}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  dateText: { fontSize: 13, fontFamily: "Inter_400Regular", marginBottom: 2 },
  screenTitle: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  savedBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, marginTop: 8 },
  savedText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  scroll: { flexGrow: 1, paddingTop: 8 },
  errText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 8, marginHorizontal: 16 },
});
