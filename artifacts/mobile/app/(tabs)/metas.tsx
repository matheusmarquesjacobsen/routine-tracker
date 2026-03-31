import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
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
function ProgressBar({ pct, color, colors }: { pct: number; color: string; colors: typeof Colors.light }) {
  const clamped = Math.min(Math.max(pct, 0), 1);
  return (
    <View style={[pb.track, { backgroundColor: colors.surfaceSecondary }]}>
      <View style={[pb.fill, { width: `${Math.round(clamped * 100)}%` as `${number}%`, backgroundColor: color }]} />
    </View>
  );
}
const pb = StyleSheet.create({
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
    <View style={[sb.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[sb.text, { color: cfg.text }]}>{cfg.label}</Text>
    </View>
  );
}
const sb = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, alignSelf: "flex-start" },
  text: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
});

// ── Check circle ──────────────────────────────────────────────────────────────
function CheckCircle({ checked, colors }: { checked: boolean; colors: typeof Colors.light }) {
  return (
    <View
      style={[
        cc.circle,
        {
          borderColor: checked ? colors.success : colors.border,
          backgroundColor: checked ? colors.success : "transparent",
        },
      ]}
    >
      {checked && <Feather name="check" size={14} color="#fff" />}
    </View>
  );
}
const cc = StyleSheet.create({
  circle: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});

// ── Goal card ─────────────────────────────────────────────────────────────────
function GoalCard({
  status,
  titulo,
  colors,
  onPress,
  onCheckPress,
  onEdit,
  checked,
  children,
}: {
  status: GoalStatus;
  titulo: string;
  colors: typeof Colors.light;
  onPress?: () => void;
  onCheckPress?: () => void;
  onEdit?: () => void;
  checked?: boolean;
  children?: React.ReactNode;
}) {
  const borderColor = status === "conquistado" ? colors.success + "60" : colors.border;

  const checkNode = onEdit ? (
    <TouchableOpacity onPress={onEdit} style={gc.editBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
      <Feather name="edit-2" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  ) : onCheckPress !== undefined ? (
    <TouchableOpacity onPress={onCheckPress} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
      <CheckCircle checked={!!checked} colors={colors} />
    </TouchableOpacity>
  ) : checked !== undefined ? (
    <CheckCircle checked={checked} colors={colors} />
  ) : null;

  const inner = (
    <>
      <View style={gc.topRow}>
        <Text style={[gc.titulo, { color: colors.text }]}>{titulo}</Text>
        <View style={gc.rightCol}>{checkNode}</View>
      </View>
      <StatusBadge status={status} colors={colors} />
      {children}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.75}
        style={[gc.card, { backgroundColor: colors.surface, borderColor }]}
      >
        {inner}
      </TouchableOpacity>
    );
  }
  return (
    <View style={[gc.card, { backgroundColor: colors.surface, borderColor }]}>
      {inner}
    </View>
  );
}
const gc = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  titulo: { flex: 1, fontSize: 14, fontFamily: "Inter_600SemiBold", lineHeight: 20 },
  rightCol: { flexShrink: 0 },
  editBtn: { padding: 4 },
});

// ── Absolutely-positioned overlay with KAV inside ─────────────────────────────
function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <View style={[ov.backdrop, { pointerEvents: "box-none" }]}>
      <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={ov.kav}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
const ov = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, zIndex: 999, backgroundColor: "rgba(0,0,0,0.48)", justifyContent: "flex-end" },
  kav: { width: "100%", zIndex: 1000 },
});

// ── Edit sheet (number/text input) ────────────────────────────────────────────
function EditSheet({
  title, placeholder, keyboardType = "numeric", onSave, onClose, colors, bottomInset = 0,
}: {
  title: string; placeholder: string; keyboardType?: "default" | "numeric" | "decimal-pad";
  onSave: (v: string) => void; onClose: () => void; colors: typeof Colors.light; bottomInset?: number;
}) {
  const [val, setVal] = useState("");
  return (
    <View style={[es.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset + 24 }]}>
      <Text style={[es.title, { color: colors.text }]}>{title}</Text>
      <TextInput
        style={[es.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }]}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
        value={val}
        onChangeText={setVal}
        autoFocus
      />
      <View style={es.row}>
        <TouchableOpacity style={[es.btn, { backgroundColor: colors.surfaceSecondary }]} onPress={onClose}>
          <Text style={[es.btnTxt, { color: colors.textMuted }]}>Cancelar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[es.btn, { backgroundColor: colors.tint }]}
          onPress={() => { onSave(val); setVal(""); }}
        >
          <Text style={[es.btnTxt, { color: "#fff" }]}>Salvar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
const es = StyleSheet.create({
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, gap: 16 },
  title: { fontSize: 17, fontFamily: "Inter_700Bold" },
  input: { borderRadius: 10, borderWidth: 1, padding: 14, fontSize: 16, fontFamily: "Inter_400Regular" },
  row: { flexDirection: "row", gap: 12 },
  btn: { flex: 1, borderRadius: 10, padding: 14, alignItems: "center" },
  btnTxt: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});

// ── Level picker sheet ────────────────────────────────────────────────────────
function LevelSheet({
  current, onSelect, onClose, colors, bottomInset = 0,
}: {
  current: string | null; onSelect: (v: string) => void; onClose: () => void;
  colors: typeof Colors.light; bottomInset?: number;
}) {
  return (
    <View style={[lv.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset + 20 }]}>
      <Text style={[es.title, { color: colors.text }]}>Nível de inglês atual</Text>
      <View style={lv.grid}>
        {INGLES_LEVELS.map((lvl) => {
          const active = current === lvl;
          return (
            <TouchableOpacity
              key={lvl}
              onPress={() => onSelect(lvl)}
              style={[
                lv.gridBtn,
                { backgroundColor: active ? colors.tint : colors.surfaceSecondary, borderColor: active ? colors.tint : colors.border },
              ]}
            >
              <Text style={[lv.gridTxt, { color: active ? "#fff" : colors.text }]}>{lvl}</Text>
              {active && <Feather name="check" size={14} color="#fff" />}
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity onPress={onClose} style={lv.cancelBtn} activeOpacity={0.7}>
        <Text style={[lv.cancelTxt, { color: colors.textMuted }]}>Cancelar</Text>
      </TouchableOpacity>
    </View>
  );
}
const lv = StyleSheet.create({
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 16, minHeight: 440 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gridBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, width: "47%", paddingVertical: 18, borderRadius: 12, borderWidth: 1.5 },
  gridTxt: { fontSize: 20, fontFamily: "Inter_700Bold" },
  cancelBtn: { alignItems: "center", paddingVertical: 14 },
  cancelTxt: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});

// ── Screen ────────────────────────────────────────────────────────────────────
type EditKey = "financeiro" | "bf" | "livros" | "linkedin_seg" | "linkedin_imp";

const EDIT_CFG: Record<EditKey, { title: string; placeholder: string; kbd: "numeric" | "decimal-pad" | "default" }> = {
  financeiro: { title: "Valor atual investido (R$)", placeholder: "Ex: 15000", kbd: "numeric" },
  bf: { title: "BF% atual", placeholder: "Ex: 14.5", kbd: "decimal-pad" },
  livros: { title: "Total de livros lidos em 2026 até agora", placeholder: "Ex: 3", kbd: "numeric" },
  linkedin_seg: { title: "Seguidores atuais no LinkedIn", placeholder: "Ex: 1840", kbd: "numeric" },
  linkedin_imp: { title: "Impressões no LinkedIn este mês", placeholder: "Ex: 12500", kbd: "numeric" },
};

export default function MetasScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const metasRef = useRef<Meta[]>([]);
  const [loading, setLoading] = useState(true);
  const [projetoName, setProjetoName] = useState("");
  const [editKey, setEditKey] = useState<EditKey | null>(null);
  const [levelOpen, setLevelOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [projetoSaved, setProjetoSaved] = useState(false);

  // Keep ref in sync so handlers see latest metas without stale closures
  useEffect(() => { metasRef.current = metas; }, [metas]);

  const load = useCallback(async () => {
    setLoading(true);
    const [ckRes, metaRes] = await Promise.all([
      supabase.from("checkins").select("*").order("data", { ascending: false }),
      supabase.from("metas").select("*"),
    ]);
    const metaData = (metaRes.data ?? []) as Meta[];
    setCheckins((ckRes.data ?? []) as Checkin[]);
    setMetas(metaData);
    const proj = metaData.find(
      (m) => m.area?.toLowerCase().replace(/[ã]/g, "a") === "projetos" && !m.titulo?.toLowerCase().includes("frezze")
    );
    if (proj?.unidade) { setProjetoName(proj.unidade); setProjetoSaved(true); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const yearCk = checkins.filter((c) => c.data >= YEAR_START);

  const energyVals = yearCk.filter((c) => c.energia_trabalho != null).map((c) => c.energia_trabalho as number);
  const energyAvg = energyVals.length > 0
    ? Math.round((energyVals.reduce((a, b) => a + b, 0) / energyVals.length) * 10) / 10
    : null;
  const energyStatus: GoalStatus = energyAvg == null ? "pendente" : energyAvg >= 7 ? "conquistado" : "em_andamento";
  const energyColor = energyAvg == null ? colors.textMuted : energyAvg >= 7 ? colors.success : energyAvg >= 5 ? colors.accent : colors.tint;

  const sonoCt = yearCk.filter((c) => c.dormiu_7h === true).length;
  const sonoPct = yearCk.length > 0 ? Math.round((sonoCt / yearCk.length) * 100) : 0;
  const sonoStatus: GoalStatus = yearCk.length === 0 ? "pendente" : sonoPct >= 80 ? "conquistado" : sonoPct >= 50 ? "em_andamento" : "pendente";

  const finMeta = metas.find((m) => m.area?.toLowerCase().includes("financeiro"));
  const finAtual = finMeta?.valor_atual ?? 0;
  const finAlvo = 60000;
  const finStatus: GoalStatus = finAtual >= finAlvo ? "conquistado" : finAtual > 0 ? "em_andamento" : "pendente";

  const bfMeta = metas.find((m) => m.area?.toLowerCase().includes("fitness") && m.titulo?.toLowerCase().includes("bf"));
  const bfAtual: number | null = bfMeta?.valor_atual ?? checkins.find((c) => c.bf_atual != null)?.bf_atual ?? null;
  const bfStatus: GoalStatus = bfAtual == null ? "pendente" : bfAtual <= 11 ? "conquistado" : bfAtual <= 15 ? "em_andamento" : "pendente";

  const inglesRow = metas.find((m) => m.area?.toLowerCase().includes("conhecimento") && m.titulo?.toLowerCase().includes("nivel"));
  const inglesLevel: string | null = inglesRow?.unidade ?? null;
  const inglesConq = inglesLevel === "C1" || inglesLevel === "C2";
  const inglesStatus: GoalStatus = inglesConq ? "conquistado" : inglesLevel ? "em_andamento" : "pendente";

  const livrosMeta = metas.find((m) => m.area?.toLowerCase().includes("conhecimento") && m.titulo?.toLowerCase().includes("livro"));
  // livros_mes in checkins = books THIS month (delta). Edit modal sets total directly.
  const livrosSumCk = yearCk.filter((c) => c.livros_mes != null).reduce((s, c) => s + (c.livros_mes ?? 0), 0);
  const livrosAtual = livrosMeta?.valor_atual ?? livrosSumCk;
  const livrosStatus: GoalStatus = livrosAtual >= 12 ? "conquistado" : livrosAtual >= 3 ? "em_andamento" : "pendente";

  const segMeta = metas.find((m) => m.area?.toLowerCase().includes("marca") && m.titulo?.toLowerCase().includes("seguidor"));
  const segCk = checkins.filter((c) => c.linkedin_seguidores != null).sort((a, b) => b.data.localeCompare(a.data));
  const segAtual: number | null = segMeta?.valor_atual ?? segCk[0]?.linkedin_seguidores ?? null;
  const segPrev: number | null = segCk[1]?.linkedin_seguidores ?? null;
  const segDelta = segAtual != null && segPrev != null ? segAtual - segPrev : null;
  const segStatus: GoalStatus = segAtual != null ? "em_andamento" : "pendente";

  const impMeta = metas.find((m) => m.area?.toLowerCase().includes("marca") && m.titulo?.toLowerCase().includes("impressao"));
  const impCk = checkins.filter((c) => c.linkedin_impressoes != null).sort((a, b) => b.data.localeCompare(a.data));
  const impAtual: number | null = impMeta?.valor_atual ?? impCk[0]?.linkedin_impressoes ?? null;
  const impPrev: number | null = impCk[1]?.linkedin_impressoes ?? null;
  const impDelta = impAtual != null && impPrev != null ? impAtual - impPrev : null;
  const impStatus: GoalStatus = impAtual != null ? "em_andamento" : "pendente";

  const findMeta = (area: string, kw: string) =>
    metas.find((m) => m.area?.toLowerCase().replace(/[úü]/g, "u").replace(/[ã]/g, "a") === area && m.titulo?.toLowerCase().includes(kw));
  const meiaMeta = findMeta("fitness", "meia maratona");
  const meiaConq = (meiaMeta?.valor_atual ?? 0) >= 1;
  const frezzeMeta = findMeta("projetos", "frezze");
  const frezzeConq = (frezzeMeta?.valor_atual ?? 0) >= 1;
  const projetoMeta = metas.find((m) => m.area?.toLowerCase().replace(/[ã]/g, "a") === "projetos" && !m.titulo?.toLowerCase().includes("frezze"));
  const projetoConq = (projetoMeta?.valor_atual ?? 0) >= 1;

  // ── Optimistic upsert ─────────────────────────────────────────────────────
  const applyMetaUpdate = (area: string, titulo: string, updates: Partial<Meta>) => {
    setMetas((prev) => {
      const existing = prev.find(
        (m) => m.area?.toLowerCase() === area.toLowerCase() && m.titulo?.toLowerCase().includes(titulo.toLowerCase())
      );
      if (existing) return prev.map((m) => (m.id === existing.id ? { ...m, ...updates } : m));
      const temp: Meta = {
        id: `tmp_${Date.now()}`, area, titulo, tipo_resposta: "number",
        frequencia: "", valor_alvo: null, valor_atual: null, unidade: null, ...updates,
      };
      return [...prev, temp];
    });
  };

  const syncMetaRemote = (area: string, titulo: string, updates: Partial<Meta>) => {
    const existing = metasRef.current.find(
      (m) => m.area?.toLowerCase() === area.toLowerCase() && m.titulo?.toLowerCase().includes(titulo.toLowerCase())
    );
    if (existing && !existing.id.startsWith("tmp_")) {
      supabase.from("metas").update(updates).eq("id", existing.id).then(() => {});
    } else {
      supabase.from("metas")
        .insert({ area, titulo, tipo_resposta: "number", frequencia: "", ...updates })
        .select().single()
        .then(({ data }) => {
          if (data) {
            setMetas((prev) => {
              const tmp = prev.find((m) => m.id.startsWith("tmp_") && m.area === area);
              if (tmp) return prev.map((m) => (m.id === tmp.id ? (data as Meta) : m));
              return [...prev, data as Meta];
            });
          }
        });
    }
  };

  // ── Binary toggle ─────────────────────────────────────────────────────────
  const toggleBinary = (meta: Meta | undefined, conq: boolean, area: string, titulo: string) => {
    const newVal = conq ? 0 : 1;
    if (meta) {
      // Always update state immediately (optimistic) — works for both real and tmp IDs
      setMetas((prev) => prev.map((m) => (m.id === meta.id ? { ...m, valor_atual: newVal } : m)));
      // Only sync to Supabase if it's a real (non-temp) record
      if (!meta.id.startsWith("tmp_")) {
        supabase.from("metas").update({ valor_atual: newVal }).eq("id", meta.id).then(() => {});
      }
    } else {
      // No record yet: create temp optimistically and insert to Supabase
      const temp: Meta = {
        id: `tmp_${Date.now()}`, area, titulo, tipo_resposta: "boolean",
        frequencia: "", valor_alvo: 1, valor_atual: newVal, unidade: null,
      };
      setMetas((prev) => [...prev, temp]);
      supabase.from("metas")
        .insert({ area, titulo, tipo_resposta: "boolean", frequencia: "", valor_alvo: 1, valor_atual: newVal })
        .select().single()
        .then(({ data }) => {
          if (data) setMetas((prev) => prev.map((m) => (m.id === temp.id ? (data as Meta) : m)));
        });
    }
  };

  // ── Edit save (async, awaited, with error handling + toast) ──────────────
  const handleEditSave = async (raw: string) => {
    if (!editKey) return;
    const num = parseFloat(raw.replace(",", "."));
    if (isNaN(num)) { setEditKey(null); return; }

    setEditKey(null);

    const normalize = (s: string) =>
      s.toLowerCase().replace(/[ãâà]/g, "a").replace(/[úü]/g, "u").replace(/[ç]/g, "c").replace(/[ó]/g, "o");

    type EditCfgEntry = { area: string; titulo: string; kw: string; updates: Partial<Meta> };
    const cfgMap: Record<EditKey, EditCfgEntry> = {
      financeiro:   { area: "financeiro",    titulo: "Reserva de R$ 60k",     kw: "reserva",   updates: { valor_atual: num, valor_alvo: 60000 } },
      bf:           { area: "fitness",       titulo: "BF% atual",             kw: "bf",        updates: { valor_atual: num, valor_alvo: 11 } },
      livros:       { area: "conhecimento",  titulo: "Livros 2026",           kw: "livro",     updates: { valor_atual: num, valor_alvo: 12 } },
      linkedin_seg: { area: "marca_pessoal", titulo: "Seguidores LinkedIn",   kw: "seguidor",  updates: { valor_atual: num } },
      linkedin_imp: { area: "marca_pessoal", titulo: "Impressoes LinkedIn",   kw: "impressao", updates: { valor_atual: num } },
    };
    const cfg = cfgMap[editKey];
    if (!cfg) return;

    const { area, titulo, kw, updates } = cfg;

    console.log("[Save] 1. Triggered. editKey:", editKey, "| value:", num, "| area:", area, "| kw:", kw);

    // Find existing by area + keyword match (never relies on exact titulo)
    const allMetas = metasRef.current;
    console.log("[Save] 2. metasRef has", allMetas.length, "records:", allMetas.map((m) => `${m.id.slice(0, 8)}|${m.area}|${m.titulo}`).join(" / "));

    const existing = allMetas.find(
      (m) => !m.id.startsWith("tmp_") &&
        normalize(m.area ?? "") === normalize(area) &&
        normalize(m.titulo ?? "").includes(kw)
    );

    console.log("[Save] 3. Existing record found:", existing ? `${existing.id} | ${existing.titulo} | valor_atual=${existing.valor_atual}` : "NONE");

    if (existing) {
      // Optimistic update immediately
      setMetas((prev) => prev.map((m) => m.id === existing.id ? { ...m, ...updates } : m));
      console.log("[Save] 4. Calling supabase UPDATE on id:", existing.id, "| payload:", JSON.stringify(updates));
      const { data, error } = await supabase.from("metas").update(updates).eq("id", existing.id).select();
      console.log("[Save] 5. Supabase response - data:", JSON.stringify(data), "| error:", error ? JSON.stringify(error) : "null");
      if (error) {
        Alert.alert("Erro ao salvar", error.message);
        return;
      }
    } else {
      console.log("[Save] 4. No existing record — calling INSERT:", area, titulo, updates);
      const { data, error } = await supabase
        .from("metas")
        .insert({ area, titulo, tipo_resposta: "number", frequencia: "", ...updates })
        .select().single();
      console.log("[Save] 5. Supabase INSERT response - data:", JSON.stringify(data), "| error:", error ? JSON.stringify(error) : "null");
      if (error) {
        Alert.alert("Erro ao salvar", error.message);
        return;
      }
      if (data) setMetas((prev) => [...prev, data as Meta]);
    }

    setToast("Valor atualizado!");
    setTimeout(() => setToast(null), 2000);
  };

  const handleInglesLevel = (level: string) => {
    const idx = (INGLES_LEVELS as readonly string[]).indexOf(level);
    applyMetaUpdate("conhecimento", "nivel ingles", { unidade: level, valor_atual: idx, valor_alvo: 4 });
    syncMetaRemote("conhecimento", "nivel ingles", { unidade: level, valor_atual: idx, valor_alvo: 4 });
    setLevelOpen(false);
  };

  const handleProjetoSave = async () => {
    if (!projetoName.trim()) return;
    const meta = metasRef.current.find(
      (m) => m.area?.toLowerCase().replace(/[ã]/g, "a") === "projetos" && !m.titulo?.toLowerCase().includes("frezze")
    );
    if (meta && !meta.id.startsWith("tmp_")) {
      const { error } = await supabase.from("metas").update({ unidade: projetoName }).eq("id", meta.id);
      if (error) { Alert.alert("Erro ao salvar", error.message); return; }
      setMetas((prev) => prev.map((m) => m.id === meta.id ? { ...m, unidade: projetoName } : m));
    }
    setProjetoSaved(true);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const activeEdit = editKey ? EDIT_CFG[editKey] : null;

  return (
    <View style={[sc.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          sc.header,
          { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <Text style={[sc.title, { color: colors.text }]}>Metas</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={sc.scroll} showsVerticalScrollIndicator={false}>

          {/* FINANCEIRO */}
          <Text style={[sc.sec, { color: colors.textMuted, marginTop: 0 }]}>FINANCEIRO</Text>
          <GoalCard
            status={finStatus}
            titulo="Reserva / Dinheiro investido"
            colors={colors}
            onEdit={() => setEditKey("financeiro")}
          >
            <Text style={[sc.det, { color: colors.textMuted }]}>
              {finAtual.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              {" de "}
              {finAlvo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </Text>
            <ProgressBar pct={finAtual / finAlvo} color={colors.success} colors={colors} />
          </GoalCard>

          {/* TRABALHO */}
          <Text style={[sc.sec, { color: colors.textMuted }]}>TRABALHO</Text>
          <GoalCard status={energyStatus} titulo="Energia média no trabalho" colors={colors}>
            {energyAvg != null ? (
              <>
                <Text style={[sc.bigVal, { color: energyColor }]}>
                  {energyAvg}
                  <Text style={[sc.bigSub, { color: colors.textMuted }]}>{" / 10 — média do ano"}</Text>
                </Text>
                <ProgressBar pct={energyAvg / 10} color={energyColor} colors={colors} />
              </>
            ) : (
              <Text style={[sc.det, { color: colors.textMuted }]}>Sem dados — registre energia nos check-ins</Text>
            )}
          </GoalCard>

          {/* FITNESS */}
          <Text style={[sc.sec, { color: colors.textMuted }]}>FITNESS</Text>

          <GoalCard
            status={meiaConq ? "conquistado" : "pendente"}
            titulo="Corri uma meia maratona"
            colors={colors}
            checked={meiaConq}
            onPress={() => toggleBinary(meiaMeta, meiaConq, "fitness", "Corri uma meia maratona")}
          >
            <Text style={[sc.det, { color: colors.textMuted }]}>
              {meiaConq ? "Meta realizada!" : "Toque para marcar"}
            </Text>
          </GoalCard>

          <GoalCard status={bfStatus} titulo="% de gordura corporal (BF)" colors={colors} onEdit={() => setEditKey("bf")}>
            <Text style={[sc.det, { color: colors.textMuted }]}>
              {bfAtual != null ? `Atual: ${bfAtual}%  →  Meta: 11%` : "Sem dados — use o lápis ou registre no check-in mensal"}
            </Text>
            {bfAtual != null && (
              <ProgressBar pct={Math.max(0, (25 - bfAtual) / 14)} color={bfStatus === "conquistado" ? colors.success : colors.accent} colors={colors} />
            )}
          </GoalCard>

          <GoalCard status={sonoStatus} titulo="Sono em dia (7h/noite)" colors={colors}>
            <Text style={[sc.det, { color: colors.textMuted }]}>
              {yearCk.length > 0 ? `${sonoPct}% das noites do ano com 7h+` : "Sem dados — registre sono nos check-ins"}
            </Text>
            {yearCk.length > 0 && (
              <ProgressBar
                pct={sonoPct / 100}
                color={sonoStatus === "conquistado" ? colors.success : sonoStatus === "em_andamento" ? colors.accent : colors.textMuted}
                colors={colors}
              />
            )}
          </GoalCard>

          {/* CONHECIMENTO */}
          <Text style={[sc.sec, { color: colors.textMuted }]}>CONHECIMENTO</Text>

          <GoalCard status={inglesStatus} titulo="Inglês nível C1" colors={colors} onEdit={() => setLevelOpen(true)}>
            <Text style={[sc.det, { color: colors.textMuted }]}>
              {inglesLevel ? `Nível atual: ${inglesLevel}` : "Toque no lápis para definir seu nível atual"}
            </Text>
          </GoalCard>

          <GoalCard
            status={livrosStatus}
            titulo="Li 12 livros em 2026"
            colors={colors}
            onEdit={() => setEditKey("livros")}
          >
            <Text style={[sc.det, { color: colors.textMuted }]}>{livrosAtual} de 12 livros</Text>
            <ProgressBar pct={livrosAtual / 12} color={livrosStatus === "conquistado" ? colors.success : colors.tint} colors={colors} />
          </GoalCard>

          {/* MARCA PESSOAL */}
          <Text style={[sc.sec, { color: colors.textMuted }]}>MARCA PESSOAL</Text>

          <GoalCard status={segStatus} titulo="Seguidores LinkedIn" colors={colors} onEdit={() => setEditKey("linkedin_seg")}>
            {segAtual != null ? (
              <View style={sc.metricRow}>
                <Text style={[sc.bigVal, { color: colors.tint }]}>{segAtual.toLocaleString("pt-BR")}</Text>
                <Text style={[sc.det, { color: colors.textMuted }]}>seguidores</Text>
                {segDelta != null && (
                  <Text style={[sc.delta, { color: segDelta >= 0 ? colors.success : colors.danger }]}>
                    {`${segDelta >= 0 ? "+" : ""}${segDelta.toLocaleString("pt-BR")} vs mês anterior`}
                  </Text>
                )}
              </View>
            ) : (
              <Text style={[sc.det, { color: colors.textMuted }]}>Registre no check-in mensal ou use o lápis</Text>
            )}
          </GoalCard>

          <GoalCard status={impStatus} titulo="Impressões mensais" colors={colors} onEdit={() => setEditKey("linkedin_imp")}>
            {impAtual != null ? (
              <View style={sc.metricRow}>
                <Text style={[sc.bigVal, { color: "#0A66C2" }]}>{impAtual.toLocaleString("pt-BR")}</Text>
                <Text style={[sc.det, { color: colors.textMuted }]}>impressões</Text>
                {impDelta != null && (
                  <Text style={[sc.delta, { color: impDelta >= 0 ? colors.success : colors.danger }]}>
                    {`${impDelta >= 0 ? "+" : ""}${impDelta.toLocaleString("pt-BR")} vs mês anterior`}
                  </Text>
                )}
              </View>
            ) : (
              <Text style={[sc.det, { color: colors.textMuted }]}>Registre no check-in mensal ou use o lápis</Text>
            )}
          </GoalCard>

          {/* PROJETOS À PARTE */}
          <Text style={[sc.sec, { color: colors.textMuted }]}>PROJETOS À PARTE</Text>

          <GoalCard
            status={frezzeConq ? "conquistado" : "pendente"}
            titulo="Frezze — mantendo proximidade"
            colors={colors}
            checked={frezzeConq}
            onPress={() => toggleBinary(frezzeMeta, frezzeConq, "projetos", "Frezze — mantendo proximidade")}
          >
            <Text style={[sc.det, { color: colors.textMuted }]}>{frezzeConq ? "Em dia" : "Toque para marcar"}</Text>
          </GoalCard>

          <GoalCard
            status={projetoConq ? "em_andamento" : "pendente"}
            titulo="Desenvolvendo algum projeto à parte"
            colors={colors}
            checked={projetoConq}
            onPress={projetoConq ? undefined : () => toggleBinary(projetoMeta, projetoConq, "projetos", "Desenvolvendo algum projeto à parte")}
            onCheckPress={projetoConq ? () => toggleBinary(projetoMeta, projetoConq, "projetos", "Desenvolvendo algum projeto à parte") : undefined}
          >
            {projetoConq ? (
              projetoSaved && projetoName.trim() ? (
                <TouchableOpacity
                  onPress={() => setProjetoSaved(false)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                  activeOpacity={0.7}
                >
                  <Text style={[sc.det, { color: colors.text, flex: 1 }]}>{projetoName}</Text>
                  <Feather name="edit-2" size={13} color={colors.textMuted} />
                </TouchableOpacity>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <TextInput
                    style={[
                      sc.projetoInput,
                      { flex: 1, backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border },
                    ]}
                    placeholder="Nome do projeto..."
                    placeholderTextColor={colors.textMuted}
                    value={projetoName}
                    onChangeText={setProjetoName}
                    returnKeyType="done"
                    onSubmitEditing={handleProjetoSave}
                    autoFocus={!projetoName}
                  />
                  <TouchableOpacity
                    onPress={handleProjetoSave}
                    style={{ backgroundColor: colors.tint, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 }}
                    activeOpacity={0.8}
                  >
                    <Text style={{ color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" }}>Salvar</Text>
                  </TouchableOpacity>
                </View>
              )
            ) : (
              <Text style={[sc.det, { color: colors.textMuted }]}>Toque para marcar como ativo</Text>
            )}
          </GoalCard>

        </ScrollView>
      )}

      {/* Overlays — absolutely positioned inside root View */}
      {activeEdit != null && (
        <Overlay onClose={() => setEditKey(null)}>
          <EditSheet
            title={activeEdit.title}
            placeholder={activeEdit.placeholder}
            keyboardType={activeEdit.kbd}
            onSave={handleEditSave}
            onClose={() => setEditKey(null)}
            colors={colors}
            bottomInset={insets.bottom}
          />
        </Overlay>
      )}
      {levelOpen && (
        <Overlay onClose={() => setLevelOpen(false)}>
          <LevelSheet
            current={inglesLevel}
            onSelect={handleInglesLevel}
            onClose={() => setLevelOpen(false)}
            colors={colors}
            bottomInset={insets.bottom}
          />
        </Overlay>
      )}

      {/* Toast notification */}
      {toast != null && (
        <View style={[tc.wrap, { pointerEvents: "none" }]}>
          <View style={[tc.toast, { backgroundColor: colors.tint }]}>
            <Feather name="check-circle" size={15} color="#fff" />
            <Text style={tc.txt}>{toast}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const tc = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFillObject, zIndex: 2000, justifyContent: "flex-end", alignItems: "center", paddingBottom: 100 },
  toast: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24 },
  txt: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

const sc = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  scroll: { padding: 16, paddingBottom: 120, gap: 10 },
  sec: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 0.8, marginTop: 18, marginBottom: 2 },
  det: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  bigVal: { fontSize: 22, fontFamily: "Inter_700Bold" },
  bigSub: { fontSize: 14, fontFamily: "Inter_400Regular" },
  metricRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  delta: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  projetoInput: { borderRadius: 8, borderWidth: 1, padding: 10, fontSize: 13, fontFamily: "Inter_400Regular" },
});
