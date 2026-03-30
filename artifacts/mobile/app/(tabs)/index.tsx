import { Feather } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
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
import { useCheckin, isLastDayOfMonth } from "@/context/CheckinContext";

type FeatherName = ComponentProps<typeof Feather>["name"];

function localTodayLabel(): string {
  const d = new Date();
  const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const months = [
    "jan", "fev", "mar", "abr", "mai", "jun",
    "jul", "ago", "set", "out", "nov", "dez",
  ];
  return `${weekdays[d.getDay()]}, ${d.getDate()} de ${months[d.getMonth()]}`;
}

function SectionHeader({
  label,
  icon,
  colors,
}: {
  label: string;
  icon: FeatherName;
  colors: typeof Colors.light;
}) {
  return (
    <View style={[sectionStyles.header, { borderBottomColor: colors.border }]}>
      <View style={[sectionStyles.iconWrap, { backgroundColor: colors.tint + "1A" }]}>
        <Feather name={icon} size={14} color={colors.tint} />
      </View>
      <Text style={[sectionStyles.label, { color: colors.tint }]}>{label}</Text>
    </View>
  );
}

const sectionStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
});

function BoolToggle({
  label,
  value,
  onChange,
  colors,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  colors: typeof Colors.light;
}) {
  const handleSim = () => {
    Haptics.selectionAsync();
    onChange(value === true ? null : true);
  };
  const handleNao = () => {
    Haptics.selectionAsync();
    onChange(value === false ? null : false);
  };

  return (
    <View style={toggleStyles.row}>
      <Text style={[toggleStyles.label, { color: colors.text }]} numberOfLines={2}>
        {label}
      </Text>
      <View style={toggleStyles.btnGroup}>
        <TouchableOpacity
          onPress={handleSim}
          style={[
            toggleStyles.btn,
            toggleStyles.simBtn,
            value === true
              ? { backgroundColor: colors.success, borderColor: colors.success }
              : { borderColor: colors.border },
          ]}
        >
          <Text
            style={[
              toggleStyles.btnText,
              { color: value === true ? "#fff" : colors.textMuted },
            ]}
          >
            Sim
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleNao}
          style={[
            toggleStyles.btn,
            toggleStyles.naoBtn,
            value === false
              ? { backgroundColor: colors.danger, borderColor: colors.danger }
              : { borderColor: colors.border },
          ]}
        >
          <Text
            style={[
              toggleStyles.btnText,
              { color: value === false ? "#fff" : colors.textMuted },
            ]}
          >
            Não
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const toggleStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  label: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    lineHeight: 20,
  },
  btnGroup: {
    flexDirection: "row",
    gap: 6,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    minWidth: 54,
    alignItems: "center",
  },
  simBtn: {},
  naoBtn: {},
  btnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});

function CollapsibleAlimentacao({
  form,
  setField,
  colors,
}: {
  form: ReturnType<typeof useCheckin>["form"];
  setField: ReturnType<typeof useCheckin>["setField"];
  colors: typeof Colors.light;
}) {
  const [open, setOpen] = useState(false);

  const totalSim = [
    form.pre_treino_dieta,
    form.cafe_dieta,
    form.almoco_dieta,
    form.lanche_dieta,
    form.janta_dieta,
  ].filter((v) => v === true).length;

  const answered = [
    form.pre_treino_dieta,
    form.cafe_dieta,
    form.almoco_dieta,
    form.lanche_dieta,
    form.janta_dieta,
  ].some((v) => v !== null);

  return (
    <View>
      <TouchableOpacity
        onPress={() => {
          Haptics.selectionAsync();
          setOpen(!open);
        }}
        style={[collapseStyles.header, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <View style={collapseStyles.left}>
          <Feather name="utensils" size={14} color={colors.textSecondary} />
          <Text style={[collapseStyles.title, { color: colors.text }]}>Alimentação</Text>
        </View>
        <View style={collapseStyles.right}>
          {answered && (
            <View style={[collapseStyles.badge, { backgroundColor: colors.success + "22" }]}>
              <Text style={[collapseStyles.badgeText, { color: colors.success }]}>
                {totalSim}/5
              </Text>
            </View>
          )}
          <Feather
            name={open ? "chevron-up" : "chevron-down"}
            size={16}
            color={colors.textMuted}
          />
        </View>
      </TouchableOpacity>
      {open && (
        <View style={[collapseStyles.body, { backgroundColor: colors.surfaceSecondary }]}>
          <BoolToggle
            label="Pré-treino dentro da dieta?"
            value={form.pre_treino_dieta}
            onChange={(v) => setField("pre_treino_dieta", v)}
            colors={colors}
          />
          <BoolToggle
            label="Café da manhã dentro da dieta?"
            value={form.cafe_dieta}
            onChange={(v) => setField("cafe_dieta", v)}
            colors={colors}
          />
          <BoolToggle
            label="Almoço dentro da dieta?"
            value={form.almoco_dieta}
            onChange={(v) => setField("almoco_dieta", v)}
            colors={colors}
          />
          <BoolToggle
            label="Lanche da tarde dentro da dieta?"
            value={form.lanche_dieta}
            onChange={(v) => setField("lanche_dieta", v)}
            colors={colors}
          />
          <BoolToggle
            label="Janta dentro da dieta?"
            value={form.janta_dieta}
            onChange={(v) => setField("janta_dieta", v)}
            colors={colors}
          />
        </View>
      )}
    </View>
  );
}

const collapseStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    marginVertical: 4,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
  },
  body: {
    marginHorizontal: 16,
    borderRadius: 10,
    marginBottom: 4,
    overflow: "hidden",
  },
});

function EnergiaSlider({
  value,
  onChange,
  colors,
}: {
  value: number;
  onChange: (v: number) => void;
  colors: typeof Colors.light;
}) {
  const energyColor =
    value >= 8 ? colors.success : value >= 5 ? colors.tint : colors.danger;

  return (
    <View style={sliderStyles.container}>
      <View style={sliderStyles.row}>
        <Text style={[sliderStyles.label, { color: colors.text }]}>
          Nível de energia no trabalho
        </Text>
        <View style={[sliderStyles.valueBadge, { backgroundColor: energyColor + "22" }]}>
          <Text style={[sliderStyles.value, { color: energyColor }]}>{value}</Text>
        </View>
      </View>
      <Slider
        style={sliderStyles.slider}
        minimumValue={1}
        maximumValue={10}
        step={1}
        value={value}
        onValueChange={(v) => onChange(Math.round(v))}
        minimumTrackTintColor={colors.tint}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.tint}
      />
      <View style={sliderStyles.labels}>
        <Text style={[sliderStyles.minLabel, { color: colors.textMuted }]}>1 — Baixo</Text>
        <Text style={[sliderStyles.maxLabel, { color: colors.textMuted }]}>10 — Alto</Text>
      </View>
    </View>
  );
}

const sliderStyles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  valueBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    minWidth: 40,
    alignItems: "center",
  },
  value: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  slider: {
    width: "100%",
    height: 40,
  },
  labels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -8,
  },
  minLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  maxLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
});

function TextRow({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  keyboardType,
  colors,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: "default" | "numeric" | "decimal-pad";
  colors: typeof Colors.light;
}) {
  return (
    <View style={textRowStyles.container}>
      <Text style={[textRowStyles.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? ""}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        keyboardType={keyboardType ?? "default"}
        style={[
          textRowStyles.input,
          multiline && textRowStyles.multiline,
          { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
        ]}
        textAlignVertical={multiline ? "top" : "center"}
      />
    </View>
  );
}

const textRowStyles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    marginBottom: 6,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  multiline: {
    minHeight: 80,
    lineHeight: 20,
  },
});

function Divider({ colors }: { colors: typeof Colors.light }) {
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
        marginHorizontal: 16,
      }}
    />
  );
}

export default function CheckinScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const { form, setField, isSaving, savedToday, error, save } = useCheckin();
  const isLastDay = isLastDayOfMonth();
  const isWeb = Platform.OS === "web";

  const handleSave = async () => {
    const result = await save();
    if (result.success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Alert.alert("Erro ao salvar", error ?? "Tente novamente.");
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: isWeb ? 64 : insets.top + 16, paddingBottom: insets.bottom + 120 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.dateText, { color: colors.textMuted }]}>
              {localTodayLabel()}
            </Text>
            <Text style={[styles.screenTitle, { color: colors.text }]}>
              Check-in
            </Text>
          </View>
          {savedToday && (
            <View style={[styles.savedBadge, { backgroundColor: colors.success + "22" }]}>
              <Feather name="check-circle" size={14} color={colors.success} />
              <Text style={[styles.savedText, { color: colors.success }]}>Salvo</Text>
            </View>
          )}
        </View>

        {/* ── FITNESS ─────────────────────────────── */}
        <SectionHeader label="Fitness" icon="activity" colors={colors} />
        <BoolToggle
          label="Treinou hoje?"
          value={form.treinou}
          onChange={(v) => setField("treinou", v)}
          colors={colors}
        />
        <Divider colors={colors} />
        <BoolToggle
          label="Dormiu 7h?"
          value={form.dormiu_7h}
          onChange={(v) => setField("dormiu_7h", v)}
          colors={colors}
        />
        <Divider colors={colors} />
        <View style={{ paddingVertical: 4 }}>
          <CollapsibleAlimentacao form={form} setField={setField} colors={colors} />
        </View>

        {/* ── TRABALHO ─────────────────────────────── */}
        <SectionHeader label="Trabalho" icon="briefcase" colors={colors} />
        <EnergiaSlider
          value={form.energia_trabalho ?? 5}
          onChange={(v) => setField("energia_trabalho", v)}
          colors={colors}
        />
        <Divider colors={colors} />
        <TextRow
          label="Principal avanço do dia"
          value={form.avanco_dia ?? ""}
          onChange={(v) => setField("avanco_dia", v || null)}
          placeholder="O que foi conquistado hoje?"
          multiline
          colors={colors}
        />

        {/* ── CONHECIMENTO ─────────────────────────── */}
        <SectionHeader label="Conhecimento" icon="book-open" colors={colors} />
        <BoolToggle
          label="Leu notícias hoje?"
          value={form.leu_noticias}
          onChange={(v) => setField("leu_noticias", v)}
          colors={colors}
        />
        <Divider colors={colors} />
        <BoolToggle
          label="Leu 10 páginas do livro?"
          value={form.leu_10_paginas}
          onChange={(v) => setField("leu_10_paginas", v)}
          colors={colors}
        />
        <Divider colors={colors} />
        <BoolToggle
          label="Praticou inglês hoje?"
          value={form.praticou_ingles}
          onChange={(v) => setField("praticou_ingles", v)}
          colors={colors}
        />

        {/* ── MARCA PESSOAL ─────────────────────────── */}
        <SectionHeader label="Marca Pessoal" icon="linkedin" colors={colors} />
        <BoolToggle
          label="Fez post no LinkedIn hoje?"
          value={form.post_linkedin}
          onChange={(v) => setField("post_linkedin", v)}
          colors={colors}
        />

        {/* ── FINANCEIRO (último dia do mês) ─────────── */}
        {isLastDay && (
          <>
            <SectionHeader label="Financeiro" icon="dollar-sign" colors={colors} />
            <TextRow
              label="Quanto guardou esse mês? (R$)"
              value={form.poupanca_mes != null ? String(form.poupanca_mes) : ""}
              onChange={(v) => setField("poupanca_mes", v ? Number(v) : null)}
              placeholder="0,00"
              keyboardType="decimal-pad"
              colors={colors}
            />
            <Divider colors={colors} />
            <TextRow
              label="Saldo total atual (R$)"
              value={form.saldo_total != null ? String(form.saldo_total) : ""}
              onChange={(v) => setField("saldo_total", v ? Number(v) : null)}
              placeholder="0,00"
              keyboardType="decimal-pad"
              colors={colors}
            />
          </>
        )}

        {/* ── SAÚDE (último dia do mês) ─────────────── */}
        {isLastDay && (
          <>
            <SectionHeader label="Saúde" icon="heart" colors={colors} />
            <BoolToggle
              label="Realizou consulta ou exame?"
              value={form.realizou_consulta}
              onChange={(v) => setField("realizou_consulta", v)}
              colors={colors}
            />
            <Divider colors={colors} />
            <BoolToggle
              label="Tratamento do estômago em dia?"
              value={form.tratamento_estomago}
              onChange={(v) => setField("tratamento_estomago", v)}
              colors={colors}
            />
          </>
        )}

        {/* ── PROJETOS À PARTE (último dia do mês) ──── */}
        {isLastDay && (
          <>
            <SectionHeader label="Projetos à Parte" icon="layers" colors={colors} />
            <BoolToggle
              label="Trabalhou em algum projeto?"
              value={form.trabalhou_projeto}
              onChange={(v) => setField("trabalhou_projeto", v)}
              colors={colors}
            />
            <Divider colors={colors} />
            <TextRow
              label="Qual projeto e o que avançou?"
              value={form.qual_projeto ?? ""}
              onChange={(v) => setField("qual_projeto", v || null)}
              placeholder="Descreva o projeto e o progresso..."
              multiline
              colors={colors}
            />
          </>
        )}

        {/* ── PALAVRA DO DIA ────────────────────────── */}
        <View
          style={[
            wordStyles.container,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[wordStyles.label, { color: colors.text }]}>
            💬 Palavra do dia
          </Text>
          <TextInput
            value={form.palavra_do_dia ?? ""}
            onChangeText={(v) => setField("palavra_do_dia", v || null)}
            placeholder="Uma palavra ou frase que resume o seu dia..."
            placeholderTextColor={colors.textMuted}
            style={[wordStyles.input, { color: colors.text }]}
          />
        </View>

        {/* ── SALVAR ────────────────────────────────── */}
        <TouchableOpacity
          onPress={handleSave}
          disabled={isSaving}
          style={[styles.saveBtn, { backgroundColor: colors.tint }]}
        >
          {isSaving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Feather name="save" size={18} color="#fff" />
              <Text style={styles.saveBtnText}>
                {savedToday ? "Atualizar check-in" : "Salvar check-in"}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const wordStyles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  label: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 10,
  },
  input: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
    paddingVertical: 4,
  },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  dateText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 2,
  },
  screenTitle: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  savedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 8,
  },
  savedText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  saveBtn: {
    marginHorizontal: 16,
    marginTop: 24,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
});
