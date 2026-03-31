import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { supabase } from "@/lib/supabase";
import type { Checkin } from "@/lib/supabase";

function localTodayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isLastDayOfMonth(): boolean {
  const d = new Date();
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === lastDay;
}

type CheckinForm = Omit<Checkin, "id" | "created_at">;

const defaultForm = (): CheckinForm => ({
  data: localTodayString(),
  treinou: null,
  dormiu_7h: null,
  pre_treino_dieta: null,
  cafe_dieta: null,
  almoco_dieta: null,
  lanche_dieta: null,
  janta_dieta: null,
  energia_trabalho: 5,
  avanco_dia: null,
  leu_noticias: null,
  leu_10_paginas: null,
  praticou_ingles: null,
  post_linkedin: null,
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

type CheckinContextType = {
  form: CheckinForm;
  existingId: string | null;
  isLoading: boolean;
  isSaving: boolean;
  savedToday: boolean;
  error: string | null;
  setField: <K extends keyof CheckinForm>(key: K, value: CheckinForm[K]) => void;
  save: () => Promise<{ success: boolean; id?: string }>;
};

const CheckinContext = createContext<CheckinContextType | null>(null);

export function CheckinProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<CheckinForm>(defaultForm());
  const [existingId, setExistingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedToday, setSavedToday] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const loadToday = async () => {
      setIsLoading(true);
      const today = localTodayString();
      const { data, error: err } = await supabase
        .from("checkins")
        .select("*")
        .eq("data", today)
        .maybeSingle();
      if (!mounted.current) return;
      if (err) {
        setError(err.message);
      } else if (data) {
        const { id, created_at, ...rest } = data as Checkin;
        setForm(rest as CheckinForm);
        setExistingId(id);
        setSavedToday(true);
      } else {
        setForm(defaultForm());
        setExistingId(null);
        setSavedToday(false);
      }
      setIsLoading(false);
    };
    loadToday();
  }, []);

  const setField = useCallback(
    <K extends keyof CheckinForm>(key: K, value: CheckinForm[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const save = useCallback(async () => {
    setIsSaving(true);
    setError(null);
    const payload = { ...form, data: localTodayString() };
    let result: { data: Checkin | null; error: { message: string } | null };
    if (existingId) {
      result = await supabase
        .from("checkins")
        .update(payload)
        .eq("id", existingId)
        .select()
        .single() as typeof result;
    } else {
      result = await supabase
        .from("checkins")
        .insert(payload)
        .select()
        .single() as typeof result;
    }
    if (!mounted.current) return { success: false };
    if (result.error) {
      setError(result.error.message);
      setIsSaving(false);
      return { success: false };
    }
    if (result.data) {
      setExistingId(result.data.id);
      setSavedToday(true);
      // If monthly check-in includes books read this month, add to running total in metas
      if (form.livros_mes != null && form.livros_mes > 0) {
        const { data: livrosMeta } = await supabase
          .from("metas")
          .select("*")
          .ilike("titulo", "%livro%")
          .maybeSingle();
        const currentTotal = (livrosMeta as { valor_atual: number | null } | null)?.valor_atual ?? 0;
        const newTotal = currentTotal + form.livros_mes;
        if (livrosMeta) {
          await supabase.from("metas").update({ valor_atual: newTotal }).eq("id", (livrosMeta as { id: string }).id);
        } else {
          await supabase.from("metas").insert({
            area: "conhecimento", titulo: "Livros 2026",
            tipo_resposta: "number", valor_alvo: 12, valor_atual: newTotal,
          });
        }
      }
    }
    setIsSaving(false);
    return { success: true, id: result.data?.id };
  }, [form, existingId]);

  return (
    <CheckinContext.Provider
      value={{ form, existingId, isLoading, isSaving, savedToday, error, setField, save }}
    >
      {children}
    </CheckinContext.Provider>
  );
}

export function useCheckin(): CheckinContextType {
  const ctx = useContext(CheckinContext);
  if (!ctx) throw new Error("useCheckin must be used within CheckinProvider");
  return ctx;
}
