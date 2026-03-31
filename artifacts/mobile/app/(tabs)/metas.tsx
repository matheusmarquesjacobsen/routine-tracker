import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { supabase } from "@/lib/supabase";
import type { Checkin, Meta } from "@/lib/supabase";

const YEAR_START = "2026-01-01";
const INGLES_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
type GoalStatus = "conquistado" | "em_andamento" | "pendente";

// ── Progress bar ──────────────────────────────────────────────────────────────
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
          {
            width: `${Math.round(clamped * 100)}%` as `${number}%`,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
}

const pbStyles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
});

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status, colors }: { status: GoalStatus; colors: typeof Colors.light }) {
  const cfg =
    status === "conquistado"
      ? { label: "✓ Conquistado", bg: colors.success + "1A", text: colors.success }
      : status === "em_andamento"
      ? { label: "→ Em andamento", bg: colors.accent + "22", text: colors.accent }
      : { label: "○ Pendente", bg: colors.surfaceSecondary, text: colors.textMuted };
  return (
    <View style={[badgeStyles.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[badgeStyles.text, { color: cfg.text }]}>{cfg.label}</Text>
    </View>
  );
}

const badgeStyles = StyleSheet.create({
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20, flexShrink: 0 },
  text: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
});

// ── Goal card ─────────────────────────────────────────────────────────────────
function GoalCard({
  status,
  titulo,
  colors,
  onPress,
  onEdit,
  children,
}: {
  status: GoalStatus;
  titulo: string;
  colors: typeof Colors.light;
  onPress?: () => void;
  onEdit?: () => void;
  children?: React.ReactNode;
}) {
  const borderColor = status === "conquistado" ? colors.success + "50" : colors.border;
  const inner = (
    <>
      <View style={cardStyles.topRow}>
        <Text style={[cardStyles.titulo, { color: colors.text }]}>{titulo}</Text>
        <View style={cardStyles.rightSide}>
          <StatusBadge status={status} colors={colors} />
          {onEdit && (
            <TouchableOpacity
              onPress={onEdit}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Feather name="edit-2" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {children}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        style={[cardStyles.card, { backgroundColor: colors.surface, borderColor }]}
      >
        {inner}
      </TouchableOpacity>
    );
  }
  return (
    <View style={[cardStyles.card, { backgroundColor: colors.surface, borderColor }]}>
      {inner}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  titulo: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  rightSide: {
    alignItems: "flex-end",
    gap: 6,
    flexShrink: 0,
  },
});

// ── Edit modal ────────────────────────────────────────────────────────────────
function EditModal({
  visible,
  title,
  placeholder,
  keyboardType = "numeric",
  onSave,
  onClose,
  colors,
}: {
  visible: boolean;
  title: string;
  placeholder: string;
  keyboardType?: "default" | "numeric" | "decimal-pad";
  onSave: (v: string) => void;
  onClose: () => void;
  colors: typeof Colors.light;
}) {
  const [value, setValue] = useState("");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <TouchableOpacity style={modalStyles.overlay} activeOpacity={1} onPress={onClose}>
          <TouchableOpacity
            activeOpacity={1}
            style={[modalStyles.sheet, { backgroundColor: colors.surface }]}
          >
            <Text style={[modalStyles.sheetTitle, { color: colors.text }]}>{title}</Text>
            <TextInput
              style={[
                modalStyles.input,
                {
                  backgroundColor: colors.surfaceSecondary,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
              placeholder={placeholder}
              placeholderTextColor={colors.textMuted}
              keyboardType={keyboardType}
              value={value}
              onChangeText={setValue}
              autoFocus
            />
            <View style={modalStyles.btnRow}>
              <TouchableOpacity
                style={[modalStyles.btn, { backgroundColor: colors.surfaceSecondary }]}
                onPress={onClose}
              >
                <Text style={[modalStyles.btnText, { color: colors.textMuted }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[modalStyles.btn, { backgroundColor: colors.tint }]}
                onPress={() => {
                  onSave(value);
                  setValue("");
                }}
              >
                <Text style={[modalStyles.btnText, { color: "#fff" }]}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Level picker modal ────────────────────────────────────────────────────────
function LevelPickerModal({
  visible,
  current,
  onSelect,
  onClose,
  colors,
}: {
  visible: boolean;
  current: string | null;
  onSelect: (v: string) => void;
  onClose: () => void;
  colors: typeof Colors.light;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={modalStyles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity
          activeOpacity={1}
          style={[modalStyles.sheet, { backgroundColor: colors.surface }]}
        >
          <Text style={[modalStyles.sheetTitle, { color: colors.text }]}>
            Nível de inglês atual
          </Text>
          <View style={{ gap: 8 }}>
            {INGLES_LEVELS.map((lvl) => {
              const active = current === lvl;
              return (
                <TouchableOpacity
                  key={lvl}
                  onPress={() => onSelect(lvl)}
                  style={[
                    levelStyles.row,
                    {
                      backgroundColor: active ? colors.tint + "22" : colors.surfaceSecondary,
                      borderColor: active ? colors.tint : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[levelStyles.lvlText, { color: active ? colors.tint : colors.text }]}
                  >
                    {lvl}
                  </Text>
                  {active && <Feather name="check" size={16} color={colors.tint} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const levelStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  lvlText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    gap: 16,
    paddingBottom: 36,
  },
  sheetTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  btnRow: { flexDirection: "row", gap: 12 },
  btn: {
    flex: 1,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
  },
  btnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});

// ── Screen ────────────────────────────────────────────────────────────────────
export default function MetasScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [loading, setLoading] = useState(true);
  const [projetoName, setProjetoName] = useState("");

  const [editModal, setEditModal] = useState<{
    key: string;
    title: string;
    placeholder: string;
    keyboard: "numeric" | "decimal-pad" | "default";
  } | null>(null);
  const [levelModalOpen, setLevelModalOpen] = useState(false);

  // ── Load data ───────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    const [ckRes, metaRes] = await Promise.all([
      supabase.from("checkins").select("*").order("data", { ascending: false }),
      supabase.from("metas").select("*"),
    ]);
    const metaData = (metaRes.data ?? []) as Meta[];
    setCheckins((ckRes.data ?? []) as Checkin[]);
    setMetas(metaData);
    const projetoRow = metaData.find(
      (m) =>
        m.area?.toLowerCase().includes("projeto") &&
        m.titulo?.toLowerCase().includes("paralelo")
    );
    if (projetoRow?.unidade) setProjetoName(projetoRow.unidade);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ── Derived values ──────────────────────────────────────────────────────
  const yearCheckins = checkins.filter((c) => c.data >= YEAR_START);

  // Energy (avg since Jan 1 2026)
  const energyVals = yearCheckins
    .filter((c) => c.energia_trabalho != null)
    .map((c) => c.energia_trabalho as number);
  const energyAvg =
    energyVals.length > 0
      ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10
      : null;
  const energyStatus: GoalStatus =
    energyAvg == null ? "pendente" : energyAvg >= 7 ? "conquistado" : "em_andamento";
  const energyColor =
    energyAvg == null
      ? colors.textMuted
      : energyAvg >= 7
      ? colors.success
      : energyAvg >= 5
      ? colors.accent
      : colors.tint;

  // Sono (% of year check-ins with 7h+)
  const sonoCount = yearCheckins.filter((c) => c.dormiu_7h === true).length;
  const sonoPct =
    yearCheckins.length > 0 ? Math.round((sonoCount / yearCheckins.length) * 100) : 0;
  const sonoStatus: GoalStatus =
    yearCheckins.length === 0
      ? "pendente"
      : sonoPct >= 80
      ? "conquistado"
      : sonoPct >= 50
      ? "em_andamento"
      : "pendente";

  // Financial
  const finMeta = metas.find((m) => m.area?.toLowerCase().includes("financeiro"));
  const finAtual = finMeta?.valor_atual ?? 0;
  const finAlvo = 60000;
  const finPct = finAtual / finAlvo;
  const finStatus: GoalStatus =
    finPct >= 1 ? "conquistado" : finPct >= 0.05 ? "em_andamento" : "pendente";

  // BF%
  const bfMeta = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("fitness") && m.titulo?.toLowerCase().includes("bf")
  );
  const bfFromCheckin = checkins.find((c) => c.bf_atual != null)?.bf_atual ?? null;
  const bfAtual: number | null = bfMeta?.valor_atual ?? bfFromCheckin;
  const bfStatus: GoalStatus =
    bfAtual == null
      ? "pendente"
      : bfAtual <= 11
      ? "conquistado"
      : bfAtual <= 15
      ? "em_andamento"
      : "pendente";

  // Inglês
  const inglesMetaRow = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("conhecimento") &&
      m.titulo?.toLowerCase().includes("nivel")
  );
  const inglesLevel: string | null = inglesMetaRow?.unidade ?? null;
  const inglesConquistado = inglesLevel === "C1" || inglesLevel === "C2";
  const inglesStatus: GoalStatus = inglesConquistado
    ? "conquistado"
    : inglesLevel
    ? "em_andamento"
    : "pendente";

  // Livros
  const livrosMeta = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("conhecimento") &&
      m.titulo?.toLowerCase().includes("livro")
  );
  const livrosFromCheckin = checkins.find((c) => c.livros_mes != null)?.livros_mes ?? 0;
  const livrosAtual = livrosMeta?.valor_atual ?? livrosFromCheckin;
  const livrosStatus: GoalStatus =
    livrosAtual >= 12 ? "conquistado" : livrosAtual >= 3 ? "em_andamento" : "pendente";

  // LinkedIn seguidores
  const segMeta = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("marca") &&
      m.titulo?.toLowerCase().includes("seguidor")
  );
  const segCheckins = checkins
    .filter((c) => c.linkedin_seguidores != null)
    .sort((a, b) => b.data.localeCompare(a.data));
  const segAtual: number | null = segMeta?.valor_atual ?? segCheckins[0]?.linkedin_seguidores ?? null;
  const segPrev: number | null = segCheckins[1]?.linkedin_seguidores ?? null;
  const segDelta = segAtual != null && segPrev != null ? segAtual - segPrev : null;
  const segStatus: GoalStatus = segAtual != null ? "em_andamento" : "pendente";

  // LinkedIn impressões
  const impMeta = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("marca") &&
      m.titulo?.toLowerCase().includes("impressao")
  );
  const impCheckins = checkins
    .filter((c) => c.linkedin_impressoes != null)
    .sort((a, b) => b.data.localeCompare(a.data));
  const impAtual: number | null = impMeta?.valor_atual ?? impCheckins[0]?.linkedin_impressoes ?? null;
  const impPrev: number | null = impCheckins[1]?.linkedin_impressoes ?? null;
  const impDelta = impAtual != null && impPrev != null ? impAtual - impPrev : null;
  const impStatus: GoalStatus = impAtual != null ? "em_andamento" : "pendente";

  // Binary goals
  const findBinaryMeta = (area: string, keyword: string) =>
    metas.find(
      (m) =>
        m.area?.toLowerCase().replace(/[úü]/g, "u").replace(/[ã]/g, "a") === area &&
        m.titulo?.toLowerCase().includes(keyword)
    );

  const meiaMeta = findBinaryMeta("fitness", "meia maratona");
  const meiaConquistado = (meiaMeta?.valor_atual ?? 0) >= 1;
  const meiaStatus: GoalStatus = meiaConquistado ? "conquistado" : "pendente";

  const frezzeMeta = findBinaryMeta("projetos", "frezze");
  const frezzeConquistado = (frezzeMeta?.valor_atual ?? 0) >= 1;
  const frezzeStatus: GoalStatus = frezzeConquistado ? "conquistado" : "pendente";

  const projetoMeta = metas.find(
    (m) =>
      m.area?.toLowerCase().includes("projeto") &&
      m.titulo?.toLowerCase().includes("paralelo")
  );
  const projetoConquistado = (projetoMeta?.valor_atual ?? 0) >= 1;
  const projetoStatus: GoalStatus = projetoConquistado ? "conquistado" : "pendente";

  // ── Handlers ────────────────────────────────────────────────────────────
  const upsertMeta = useCallback(
    async (area: string, titulo: string, updates: Partial<Meta>) => {
      const existing = metas.find(
        (m) =>
          m.area?.toLowerCase() === area.toLowerCase() &&
          m.titulo?.toLowerCase().includes(titulo.toLowerCase())
      );
      if (existing) {
        await supabase.from("metas").update(updates).eq("id", existing.id);
        setMetas((prev) =>
          prev.map((m) => (m.id === existing.id ? { ...m, ...updates } : m))
        );
      } else {
        const { data } = await supabase
          .from("metas")
          .insert({ area, titulo, tipo_resposta: "number", ...updates })
          .select()
          .single();
        if (data) setMetas((prev) => [...prev, data as Meta]);
      }
    },
    [metas]
  );

  const toggleBinary = useCallback(
    async (
      meta: Meta | undefined,
      conquistado: boolean,
      area: string,
      titulo: string,
      extra?: Partial<Meta>
    ) => {
      const newVal = conquistado ? 0 : 1;
      if (meta) {
        await supabase
          .from("metas")
          .update({ valor_atual: newVal, ...extra })
          .eq("id", meta.id);
        setMetas((prev) =>
          prev.map((m) =>
            m.id === meta.id ? { ...m, valor_atual: newVal, ...extra } : m
          )
        );
      } else {
        const { data } = await supabase
          .from("metas")
          .insert({
            area,
            titulo,
            tipo_resposta: "boolean",
            valor_alvo: 1,
            valor_atual: newVal,
            ...extra,
          })
          .select()
          .single();
        if (data) setMetas((prev) => [...prev, data as Meta]);
      }
    },
    [metas]
  );

  const handleEditSave = useCallback(
    async (raw: string) => {
      if (!editModal) return;
      const num = parseFloat(raw.replace(",", "."));
      if (isNaN(num)) {
        setEditModal(null);
        return;
      }
      switch (editModal.key) {
        case "financeiro":
          await upsertMeta("financeiro", "Reserva de R$ 60k", {
            valor_atual: num,
            valor_alvo: 60000,
          });
          break;
        case "bf":
          await upsertMeta("fitness", "BF% atual", { valor_atual: num, valor_alvo: 11 });
          break;
        case "livros":
          await upsertMeta("conhecimento", "Livros 2026", {
            valor_atual: num,
            valor_alvo: 12,
          });
          break;
        case "linkedin_seg":
          await upsertMeta("marca_pessoal", "Seguidores LinkedIn", { valor_atual: num });
          break;
        case "linkedin_imp":
          await upsertMeta("marca_pessoal", "Impressoes LinkedIn", { valor_atual: num });
          break;
      }
      setEditModal(null);
    },
    [editModal, upsertMeta]
  );

  const handleInglesLevel = useCallback(
    async (level: string) => {
      await upsertMeta("conhecimento", "nivel ingles", {
        unidade: level,
        valor_atual: (INGLES_LEVELS as readonly string[]).indexOf(level),
        valor_alvo: 4,
      });
      setLevelModalOpen(false);
    },
    [upsertMeta]
  );

  const handleProjetoNameBlur = useCallback(async () => {
    if (!projetoMeta) return;
    await supabase
      .from("metas")
      .update({ unidade: projetoName })
      .eq("id", projetoMeta.id);
    setMetas((prev) =>
      prev.map((m) =>
        m.id === projetoMeta.id ? { ...m, unidade: projetoName } : m
      )
    );
  }, [projetoMeta, projetoName]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <View style={[S.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          S.header,
          {
            paddingTop: isWeb ? 64 : insets.top + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text style={[S.headerTitle, { color: colors.text }]}>Metas</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>

          {/* ── FINANCEIRO ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted, marginTop: 0 }]}>
            FINANCEIRO
          </Text>
          <GoalCard
            status={finStatus}
            titulo="Reserva / Dinheiro investido"
            colors={colors}
            onEdit={() =>
              setEditModal({
                key: "financeiro",
                title: "Valor atual investido (R$)",
                placeholder: "Ex: 15000",
                keyboard: "numeric",
              })
            }
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {finAtual.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              {" de "}
              {finAlvo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </Text>
            <ProgressBar pct={finPct} color={colors.success} colors={colors} />
          </GoalCard>

          {/* ── TRABALHO ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted }]}>TRABALHO</Text>
          <GoalCard
            status={energyStatus}
            titulo="Energia média no trabalho"
            colors={colors}
          >
            {energyAvg != null ? (
              <>
                <Text style={[S.bigValue, { color: energyColor }]}>
                  {energyAvg}
                  <Text style={[S.bigValueSub, { color: colors.textMuted }]}>
                    {" / 10 — média do ano"}
                  </Text>
                </Text>
                <ProgressBar pct={energyAvg / 10} color={energyColor} colors={colors} />
              </>
            ) : (
              <Text style={[S.detalhe, { color: colors.textMuted }]}>
                Sem dados ainda — registre energia nos check-ins
              </Text>
            )}
          </GoalCard>

          {/* ── FITNESS ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted }]}>FITNESS</Text>

          {/* Meia maratona */}
          <GoalCard
            status={meiaStatus}
            titulo="Corri uma meia maratona"
            colors={colors}
            onPress={() =>
              toggleBinary(meiaMeta, meiaConquistado, "fitness", "Corri uma meia maratona")
            }
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {meiaConquistado ? "Meta realizada!" : "Ainda não realizado"}
            </Text>
          </GoalCard>

          {/* BF% */}
          <GoalCard
            status={bfStatus}
            titulo="% de gordura corporal (BF)"
            colors={colors}
            onEdit={() =>
              setEditModal({
                key: "bf",
                title: "BF% atual",
                placeholder: "Ex: 14.5",
                keyboard: "decimal-pad",
              })
            }
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {bfAtual != null
                ? `Atual: ${bfAtual}%  →  Meta: 11%`
                : "Sem dados — use o lápis ou registre no check-in mensal"}
            </Text>
            {bfAtual != null && (
              <ProgressBar
                pct={Math.max(0, (25 - bfAtual) / 14)}
                color={bfStatus === "conquistado" ? colors.success : colors.accent}
                colors={colors}
              />
            )}
          </GoalCard>

          {/* Sono */}
          <GoalCard status={sonoStatus} titulo="Sono em dia (7h/noite)" colors={colors}>
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {yearCheckins.length > 0
                ? `${sonoPct}% das noites do ano com 7h+`
                : "Sem dados ainda — registre sono nos check-ins"}
            </Text>
            {yearCheckins.length > 0 && (
              <ProgressBar
                pct={sonoPct / 100}
                color={
                  sonoStatus === "conquistado"
                    ? colors.success
                    : sonoStatus === "em_andamento"
                    ? colors.accent
                    : colors.textMuted
                }
                colors={colors}
              />
            )}
          </GoalCard>

          {/* ── CONHECIMENTO ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted }]}>CONHECIMENTO</Text>

          {/* Inglês */}
          <GoalCard
            status={inglesStatus}
            titulo="Inglês nível C1"
            colors={colors}
            onEdit={() => setLevelModalOpen(true)}
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {inglesLevel
                ? `Nível atual: ${inglesLevel}`
                : "Toque no lápis para definir seu nível atual"}
            </Text>
          </GoalCard>

          {/* Livros */}
          <GoalCard
            status={livrosStatus}
            titulo="Li 12 livros em 2026"
            colors={colors}
            onEdit={() =>
              setEditModal({
                key: "livros",
                title: "Livros lidos até agora em 2026",
                placeholder: "Ex: 3",
                keyboard: "numeric",
              })
            }
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {livrosAtual} de 12 livros
            </Text>
            <ProgressBar
              pct={livrosAtual / 12}
              color={livrosStatus === "conquistado" ? colors.success : colors.tint}
              colors={colors}
            />
          </GoalCard>

          {/* ── MARCA PESSOAL ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted }]}>MARCA PESSOAL</Text>

          {/* LinkedIn seguidores */}
          <GoalCard
            status={segStatus}
            titulo="Seguidores LinkedIn"
            colors={colors}
            onEdit={() =>
              setEditModal({
                key: "linkedin_seg",
                title: "Seguidores atuais no LinkedIn",
                placeholder: "Ex: 1840",
                keyboard: "numeric",
              })
            }
          >
            {segAtual != null ? (
              <View style={S.metricRow}>
                <Text style={[S.bigValue, { color: colors.tint }]}>
                  {segAtual.toLocaleString("pt-BR")}
                </Text>
                {segDelta != null && (
                  <Text
                    style={[
                      S.delta,
                      { color: segDelta >= 0 ? colors.success : colors.danger },
                    ]}
                  >
                    {segDelta >= 0 ? "+" : ""}
                    {segDelta.toLocaleString("pt-BR")} vs mês anterior
                  </Text>
                )}
              </View>
            ) : (
              <Text style={[S.detalhe, { color: colors.textMuted }]}>
                Registre no check-in mensal ou use o lápis
              </Text>
            )}
          </GoalCard>

          {/* LinkedIn impressões */}
          <GoalCard
            status={impStatus}
            titulo="Impressões mensais"
            colors={colors}
            onEdit={() =>
              setEditModal({
                key: "linkedin_imp",
                title: "Impressões no LinkedIn este mês",
                placeholder: "Ex: 12500",
                keyboard: "numeric",
              })
            }
          >
            {impAtual != null ? (
              <View style={S.metricRow}>
                <Text style={[S.bigValue, { color: "#0A66C2" }]}>
                  {impAtual.toLocaleString("pt-BR")}
                </Text>
                {impDelta != null && (
                  <Text
                    style={[
                      S.delta,
                      { color: impDelta >= 0 ? colors.success : colors.danger },
                    ]}
                  >
                    {impDelta >= 0 ? "+" : ""}
                    {impDelta.toLocaleString("pt-BR")} vs mês anterior
                  </Text>
                )}
              </View>
            ) : (
              <Text style={[S.detalhe, { color: colors.textMuted }]}>
                Registre no check-in mensal ou use o lápis
              </Text>
            )}
          </GoalCard>

          {/* ── PROJETOS À PARTE ── */}
          <Text style={[S.sectionLabel, { color: colors.textMuted }]}>
            PROJETOS À PARTE
          </Text>

          {/* Frezze */}
          <GoalCard
            status={frezzeStatus}
            titulo="Frezze — mantendo proximidade"
            colors={colors}
            onPress={() =>
              toggleBinary(
                frezzeMeta,
                frezzeConquistado,
                "projetos",
                "Frezze — mantendo proximidade"
              )
            }
          >
            <Text style={[S.detalhe, { color: colors.textMuted }]}>
              {frezzeConquistado ? "Em dia" : "Ainda não"}
            </Text>
          </GoalCard>

          {/* Projeto paralelo */}
          <GoalCard
            status={projetoStatus}
            titulo="Desenvolvendo algum projeto à parte"
            colors={colors}
            onPress={() =>
              toggleBinary(
                projetoMeta,
                projetoConquistado,
                "projetos",
                "Desenvolvendo algum projeto à parte"
              )
            }
          >
            {projetoConquistado ? (
              <TextInput
                style={[
                  S.projetoInput,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="Nome do projeto..."
                placeholderTextColor={colors.textMuted}
                value={projetoName}
                onChangeText={setProjetoName}
                onBlur={handleProjetoNameBlur}
              />
            ) : (
              <Text style={[S.detalhe, { color: colors.textMuted }]}>
                Toque para marcar como ativo
              </Text>
            )}
          </GoalCard>

        </ScrollView>
      )}

      {/* Modals */}
      <EditModal
        visible={editModal != null}
        title={editModal?.title ?? ""}
        placeholder={editModal?.placeholder ?? ""}
        keyboardType={editModal?.keyboard ?? "numeric"}
        onSave={handleEditSave}
        onClose={() => setEditModal(null)}
        colors={colors}
      />
      <LevelPickerModal
        visible={levelModalOpen}
        current={inglesLevel}
        onSelect={handleInglesLevel}
        onClose={() => setLevelModalOpen(false)}
        colors={colors}
      />
    </View>
  );
}

const S = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  scroll: {
    padding: 16,
    paddingBottom: 56,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 2,
  },
  detalhe: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
  bigValue: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  bigValueSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  delta: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  projetoInput: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
});
