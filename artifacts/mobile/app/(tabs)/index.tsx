import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
import { triggerDailyMentor, triggerMonthlyMentor } from "@/lib/mentor-api";
import { signalMentorRefresh } from "@/lib/mentor-refresh";
import { supabase } from "@/lib/supabase";
import { setupNotifications, cancelNightReminder, cancelMonthlyReminder } from "@/lib/notifications";

type FeatherName = ComponentProps<typeof Feather>["name"];
type CheckinTab = "Diário" | "Mensal";

// Meta IDs — mirrors metas.tsx
const META_IDS_MONTHLY = {
  reserva:      "89c7d004-ebf9-4e11-803d-4559d7c82316",
  bf:           "d2bfc92c-5bbd-419f-9a7d-96c0a7b268b2",
  livros:       "b0e2f250-3038-4d0d-b60c-5e7f60fdef51",
  linkedin_seg: "9d23325a-c3a0-4398-b49b-ccd144dbab83",
  linkedin_imp: "b3781e11-4381-4862-9efa-14fa50352b89",
};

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

// ── Sub-tab bar ───────────────────────────────────────────────────────────────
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

// ── Section header ────────────────────────────────────────────────────────────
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

// ── Bool toggle ───────────────────────────────────────────────────────────────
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

// ── Collapsible alimentação ───────────────────────────────────────────────────
function CollapsibleAlimentacao({ form, setField, colors }: { form: ReturnType<typeof useCheckin>["form"]; setField: ReturnType<typeof useCheckin>["setField"]; colors: typeof Colors.light }) {
  const [open, setOpen] = useState(false);
  const meals = [form.pre_treino_ok, form.cafe_ok, form.almoco_ok, form.lanche_ok, form.janta_ok];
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
          <BoolToggle label="Pré-treino dentro da dieta?" value={form.pre_treino_ok} onChange={(v) => setField("pre_treino_ok", v)} colors={colors} />
          <BoolToggle label="Café da manhã dentro da dieta?" value={form.cafe_ok} onChange={(v) => setField("cafe_ok", v)} colors={colors} />
          <BoolToggle label="Almoço dentro da dieta?" value={form.almoco_ok} onChange={(v) => setField("almoco_ok", v)} colors={colors} />
          <BoolToggle label="Lanche da tarde dentro da dieta?" value={form.lanche_ok} onChange={(v) => setField("lanche_ok", v)} colors={colors} />
          <BoolToggle label="Janta dentro da dieta?" value={form.janta_ok} onChange={(v) => setField("janta_ok", v)} colors={colors} />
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

// ── Energia slider ────────────────────────────────────────────────────────────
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

// ── Field editor modal (bottom sheet) ─────────────────────────────────────────
// This is the primary editing UX for ALL text/number fields.
function FieldEditorModal({
  visible,
  title,
  initialValue,
  placeholder,
  keyboardType,
  multiline,
  onSave,
  onCancel,
  colors,
}: {
  visible: boolean;
  title: string;
  initialValue: string;
  placeholder?: string;
  keyboardType?: "default" | "decimal-pad" | "number-pad";
  multiline?: boolean;
  onSave: (val: string) => void;
  onCancel: () => void;
  colors: typeof Colors.light;
}) {
  const [draft, setDraft] = useState(initialValue);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) {
      setDraft(initialValue);
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [visible, initialValue]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable style={fem.overlay} onPress={onCancel} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={fem.kav}
        keyboardVerticalOffset={0}
      >
        <View style={[fem.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Handle */}
          <View style={[fem.handle, { backgroundColor: colors.border }]} />

          <Text style={[fem.title, { color: colors.text }]}>{title}</Text>

          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            placeholder={placeholder ?? ""}
            placeholderTextColor={colors.textMuted}
            keyboardType={keyboardType ?? "default"}
            multiline={multiline}
            style={[
              fem.input,
              multiline && fem.multiline,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
            textAlignVertical={multiline ? "top" : "center"}
            returnKeyType={multiline ? "default" : "done"}
            onSubmitEditing={multiline ? undefined : () => onSave(draft)}
          />

          <View style={fem.actions}>
            <TouchableOpacity
              onPress={onCancel}
              style={[fem.btn, fem.cancelBtn, { borderColor: colors.border }]}
              activeOpacity={0.7}
            >
              <Text style={[fem.btnTxt, { color: colors.textMuted }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSave(draft)}
              style={[fem.btn, { backgroundColor: colors.tint }]}
              activeOpacity={0.7}
            >
              <Text style={[fem.btnTxt, { color: "#fff" }]}>Salvar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const fem = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  kav: { position: "absolute", bottom: 0, left: 0, right: 0 },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
    paddingTop: 12,
    gap: 14,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 4 },
  title: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  multiline: { minHeight: 100, lineHeight: 22 },
  actions: { flexDirection: "row", gap: 10 },
  btn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  cancelBtn: { borderWidth: 1, backgroundColor: "transparent" },
  btnTxt: { fontSize: 15, fontFamily: "Inter_700Bold" },
});

// ── Tappable field row (opens FieldEditorModal) ───────────────────────────────
// Used for all text/number fields throughout both daily and monthly check-in.
function TappableFieldRow({
  label,
  displayValue,
  placeholder,
  initialValue,
  keyboardType,
  multiline,
  onSave,
  colors,
}: {
  label: string;
  displayValue: string;
  placeholder?: string;
  initialValue: string;
  keyboardType?: "default" | "decimal-pad" | "number-pad";
  multiline?: boolean;
  onSave: (val: string) => void;
  colors: typeof Colors.light;
}) {
  const [modalVisible, setModalVisible] = useState(false);
  const hasValue = displayValue.length > 0;

  return (
    <>
      <TouchableOpacity
        style={[tfr.row, { borderBottomColor: colors.border }]}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.65}
      >
        <View style={tfr.left}>
          <Text style={[tfr.label, { color: colors.text }]}>{label}</Text>
          <View style={[tfr.valueBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text
              style={[tfr.value, { color: hasValue ? colors.text : colors.textMuted }]}
              numberOfLines={multiline ? 3 : 1}
            >
              {hasValue ? displayValue : (placeholder ?? "Toque para preencher")}
            </Text>
          </View>
        </View>
        <Feather name="edit-2" size={14} color={colors.textMuted} style={{ flexShrink: 0 }} />
      </TouchableOpacity>
      <FieldEditorModal
        visible={modalVisible}
        title={label}
        initialValue={initialValue}
        placeholder={placeholder}
        keyboardType={keyboardType}
        multiline={multiline}
        onSave={(val) => { onSave(val); setModalVisible(false); }}
        onCancel={() => setModalVisible(false)}
        colors={colors}
      />
    </>
  );
}
const tfr = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
  left: { flex: 1, gap: 4 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium" },
  valueBox: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  value: { fontSize: 15, fontFamily: "Inter_400Regular" },
});

// ── Divider ───────────────────────────────────────────────────────────────────
function Divider({ colors }: { colors: typeof Colors.light }) {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: 16 }} />;
}

// ── Save button ───────────────────────────────────────────────────────────────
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
  valor_guardado_mes: number | null;
  saldo_total_atual: number | null;
  consulta_realizada: boolean | null;
  tratamento_ok: boolean | null;
  trabalhou_projeto: boolean | null;
  qual_projeto_avancos: string | null;
  bf_atual: number | null;
  livros_total_ano: number | null;
  seguidores_linkedin_mes: number | null;
  impressoes_mes: number | null;
};

const defaultMonthly = (): MonthlyForm => ({
  valor_guardado_mes: null,
  saldo_total_atual: null,
  consulta_realizada: null,
  tratamento_ok: null,
  trabalhou_projeto: null,
  qual_projeto_avancos: null,
  bf_atual: null,
  livros_total_ano: null,
  seguidores_linkedin_mes: null,
  impressoes_mes: null,
});

function fmtNum(n: number | null): string {
  return n != null ? String(n) : "";
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function CheckinScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const { form, setField, isSaving, savedToday, error, save, reload } = useCheckin();
  const isWeb = Platform.OS === "web";

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const [tab, setTab] = useState<CheckinTab>("Diário");
  const mentorFiredRef = useRef(false);
  const mentorMonthlyFiredRef = useRef(false);

  const [monthly, setMonthly] = useState<MonthlyForm>(defaultMonthly());
  const [monthlyId, setMonthlyId] = useState<string | null>(null);
  const [isSavingMonthly, setIsSavingMonthly] = useState(false);
  const [savedMonthly, setSavedMonthly] = useState(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const setM = <K extends keyof MonthlyForm>(key: K, val: MonthlyForm[K]) =>
    setMonthly((prev) => ({ ...prev, [key]: val }));

  useEffect(() => {
    setupNotifications().catch(() => {});
    const loadMonthly = async () => {
      const key = currentMonthKey();
      const { data } = await supabase.from("checkins").select("*").eq("data", key).maybeSingle();
      if (data) {
        setMonthly({
          valor_guardado_mes: data.valor_guardado_mes ?? null,
          saldo_total_atual: data.saldo_total_atual ?? null,
          consulta_realizada: data.consulta_realizada ?? null,
          tratamento_ok: data.tratamento_ok ?? null,
          trabalhou_projeto: data.trabalhou_projeto ?? null,
          qual_projeto_avancos: data.qual_projeto_avancos ?? null,
          bf_atual: data.bf_atual ?? null,
          livros_total_ano: data.livros_total_ano ?? null,
          seguidores_linkedin_mes: data.seguidores_linkedin_mes ?? null,
          impressoes_mes: data.impressoes_mes ?? null,
        });
        setMonthlyId(data.id);
        setSavedMonthly(true);
      }
    };
    loadMonthly().catch(() => {});
  }, []);

  const handleSaveDaily = async () => {
    const result = await save();
    if (!result.success) {
      Alert.alert("Erro ao salvar", error ?? "Tente novamente.");
      return;
    }

    console.log("[CheckIn] check-in saved successfully, id=", result.id);
    cancelNightReminder().catch(() => {});
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast("Check-in diário salvo com sucesso");

    if (mentorFiredRef.current) {
      console.log("[CheckIn] mentor already triggered this session, skipping");
      return;
    }
    mentorFiredRef.current = true;

    const savedCheckin = result.record as unknown as Record<string, unknown>;
    console.log("[CheckIn] mentor trigger started, checkin.data=", savedCheckin?.data ?? result.id);

    triggerDailyMentor(savedCheckin)
      .then((r) => {
        if (r) {
          console.log("[CheckIn] mentor response received, message id=", r.id);
          signalMentorRefresh();
        } else {
          console.warn("[CheckIn] mentor trigger returned null — check API server logs");
          mentorFiredRef.current = false;
        }
      })
      .catch((err) => {
        console.error("[CheckIn] mentor trigger error:", err);
        mentorFiredRef.current = false;
      });
  };

  const handleSaveMonthly = async () => {
    setIsSavingMonthly(true);
    setMonthlyError(null);
    const key = currentMonthKey();
    const payload = { ...monthly, data: key };

    let savedRecord: Record<string, unknown> | null = null;

    if (monthlyId) {
      const { data, error: e } = await supabase
        .from("checkins")
        .update(payload)
        .eq("id", monthlyId)
        .select()
        .single();
      if (e) { setMonthlyError(e.message); setIsSavingMonthly(false); return; }
      savedRecord = (data ?? null) as Record<string, unknown> | null;
    } else {
      const { data, error: e } = await supabase.from("checkins").insert(payload).select().single();
      if (e) { setMonthlyError(e.message); setIsSavingMonthly(false); return; }
      savedRecord = (data ?? null) as Record<string, unknown> | null;
      setMonthlyId(savedRecord?.id as string ?? null);
    }

    console.log("[CheckIn] check-in saved successfully, id=", savedRecord?.id ?? monthlyId);
    cancelMonthlyReminder().catch(() => {});

    // ── Sync metas.valor_atual from monthly check-in fields ──────────────────
    const metaSyncs: Array<{ id: string; val: number | null }> = [
      { id: META_IDS_MONTHLY.reserva,      val: monthly.saldo_total_atual },
      { id: META_IDS_MONTHLY.bf,           val: monthly.bf_atual },
      { id: META_IDS_MONTHLY.livros,       val: monthly.livros_total_ano },
      { id: META_IDS_MONTHLY.linkedin_seg, val: monthly.seguidores_linkedin_mes },
      { id: META_IDS_MONTHLY.linkedin_imp, val: monthly.impressoes_mes },
    ];
    await Promise.all(
      metaSyncs
        .filter((u) => u.val != null)
        .map((u) => supabase.from("metas").update({ valor_atual: u.val }).eq("id", u.id))
    );

    if (!mentorMonthlyFiredRef.current) {
      mentorMonthlyFiredRef.current = true;
      const checkinForMentor = savedRecord ?? ({ ...monthly, data: key } as unknown as Record<string, unknown>);
      console.log("[CheckIn] mentor trigger started, checkin.data=", checkinForMentor.data ?? key);
      triggerMonthlyMentor(checkinForMentor)
        .then((r) => {
          if (r) {
            console.log("[CheckIn] mentor response received, message id=", r.id);
            signalMentorRefresh();
          } else {
            console.warn("[CheckIn] mentor monthly trigger returned null — check API server logs");
            mentorMonthlyFiredRef.current = false;
          }
        })
        .catch((err) => {
          console.error("[CheckIn] mentor monthly trigger error:", err);
          mentorMonthlyFiredRef.current = false;
        });
    } else {
      console.log("[CheckIn] mentor already triggered this session, skipping");
    }

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast("Check-in mensal salvo com sucesso");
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
      <SubTabBar tabs={["Diário", "Mensal"]} active={tab} onSelect={setTab} colors={colors} />

      {/* Content */}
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
              <TappableFieldRow
                label="Principal avanço do dia"
                displayValue={form.avancos_trabalho ?? ""}
                initialValue={form.avancos_trabalho ?? ""}
                placeholder="O que foi conquistado hoje?"
                multiline
                onSave={(v) => setField("avancos_trabalho", v || null)}
                colors={colors}
              />

              <SectionHeader label="Conhecimento" icon="book-open" colors={colors} />
              <BoolToggle label="Leu notícias hoje?" value={form.leu_noticias} onChange={(v) => setField("leu_noticias", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Leu 10 páginas do livro?" value={form.leu_livro} onChange={(v) => setField("leu_livro", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Praticou inglês hoje?" value={form.praticou_ingles} onChange={(v) => setField("praticou_ingles", v)} colors={colors} />

              <SectionHeader label="Marca Pessoal" icon="linkedin" colors={colors} />
              <BoolToggle label="Fez post no LinkedIn hoje?" value={form.postou_linkedin} onChange={(v) => setField("postou_linkedin", v)} colors={colors} />

              <SaveButton onPress={handleSaveDaily} loading={isSaving} saved={savedToday} label="check-in do dia" colors={colors} />
              {error != null && <Text style={[s.errText, { color: colors.danger }]}>{error}</Text>}
            </>
          ) : (
            <>
              {/* ── FINANCEIRO ── */}
              <SectionHeader label="Financeiro" icon="dollar-sign" colors={colors} />
              <TappableFieldRow
                label="Quanto guardou esse mês? (R$)"
                displayValue={fmtNum(monthly.valor_guardado_mes)}
                initialValue={fmtNum(monthly.valor_guardado_mes)}
                placeholder="Ex: 1500"
                keyboardType="decimal-pad"
                onSave={(v) => setM("valor_guardado_mes", v ? Number(v.replace(",", ".")) : null)}
                colors={colors}
              />
              <Divider colors={colors} />
              <TappableFieldRow
                label="Saldo total atual (R$)"
                displayValue={fmtNum(monthly.saldo_total_atual)}
                initialValue={fmtNum(monthly.saldo_total_atual)}
                placeholder="Ex: 30000"
                keyboardType="decimal-pad"
                onSave={(v) => setM("saldo_total_atual", v ? Number(v.replace(",", ".")) : null)}
                colors={colors}
              />

              {/* ── SAÚDE ── */}
              <SectionHeader label="Saúde" icon="heart" colors={colors} />
              <BoolToggle label="Realizou consulta ou exame?" value={monthly.consulta_realizada} onChange={(v) => setM("consulta_realizada", v)} colors={colors} />
              <Divider colors={colors} />
              <BoolToggle label="Tratamento do estômago em dia?" value={monthly.tratamento_ok} onChange={(v) => setM("tratamento_ok", v)} colors={colors} />

              {/* ── PROJETOS ── */}
              <SectionHeader label="Projetos à Parte" icon="layers" colors={colors} />
              <BoolToggle label="Trabalhou em algum projeto?" value={monthly.trabalhou_projeto} onChange={(v) => setM("trabalhou_projeto", v)} colors={colors} />
              {monthly.trabalhou_projeto === true && (
                <>
                  <Divider colors={colors} />
                  <TappableFieldRow
                    label="Qual projeto e o que avançou?"
                    displayValue={monthly.qual_projeto_avancos ?? ""}
                    initialValue={monthly.qual_projeto_avancos ?? ""}
                    placeholder="Descreva o projeto e o progresso..."
                    multiline
                    onSave={(v) => setM("qual_projeto_avancos", v || null)}
                    colors={colors}
                  />
                </>
              )}

              {/* ── FITNESS ── */}
              <SectionHeader label="Fitness — Métricas do mês" icon="activity" colors={colors} />
              <TappableFieldRow
                label="% de gordura atual (BF%)"
                displayValue={fmtNum(monthly.bf_atual)}
                initialValue={fmtNum(monthly.bf_atual)}
                placeholder="Ex: 14.5"
                keyboardType="decimal-pad"
                onSave={(v) => setM("bf_atual", v ? Number(v.replace(",", ".")) : null)}
                colors={colors}
              />

              {/* ── CONHECIMENTO ── */}
              <SectionHeader label="Conhecimento — Métricas do mês" icon="book-open" colors={colors} />
              <TappableFieldRow
                label="Quantos livros você leu até agora no ano?"
                displayValue={fmtNum(monthly.livros_total_ano)}
                initialValue={fmtNum(monthly.livros_total_ano)}
                placeholder="Ex: 4"
                keyboardType="number-pad"
                onSave={(v) => setM("livros_total_ano", v ? Number(v) : null)}
                colors={colors}
              />

              {/* ── MARCA PESSOAL ── */}
              <SectionHeader label="Marca Pessoal — Métricas do mês" icon="bar-chart-2" colors={colors} />
              <TappableFieldRow
                label="Seguidores no LinkedIn (total atual)"
                displayValue={fmtNum(monthly.seguidores_linkedin_mes)}
                initialValue={fmtNum(monthly.seguidores_linkedin_mes)}
                placeholder="Ex: 1250"
                keyboardType="number-pad"
                onSave={(v) => setM("seguidores_linkedin_mes", v ? Number(v) : null)}
                colors={colors}
              />
              <Divider colors={colors} />
              <TappableFieldRow
                label="Impressões mensais no LinkedIn"
                displayValue={fmtNum(monthly.impressoes_mes)}
                initialValue={fmtNum(monthly.impressoes_mes)}
                placeholder="Ex: 4800"
                keyboardType="number-pad"
                onSave={(v) => setM("impressoes_mes", v ? Number(v) : null)}
                colors={colors}
              />

              {/* Save button inside scroll so it's always reachable */}
              <View style={{ paddingTop: 16 }}>
                {monthlyError != null && (
                  <Text style={[s.errText, { color: colors.danger, textAlign: "center", marginBottom: 8 }]}>{monthlyError}</Text>
                )}
                <SaveButton onPress={handleSaveMonthly} loading={isSavingMonthly} saved={savedMonthly} label="check-in do mês" colors={colors} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Success toast ── */}
      {toastMsg != null && (
        <View style={s.toastWrap} pointerEvents="none">
          <View style={[s.toast, { backgroundColor: colors.success }]}>
            <Feather name="check-circle" size={16} color="#fff" />
            <Text style={s.toastTxt}>{toastMsg}</Text>
          </View>
        </View>
      )}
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
  toastWrap: { position: "absolute", bottom: 100, left: 0, right: 0, alignItems: "center" },
  toast: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 8 },
  toastTxt: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
