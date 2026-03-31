import OpenAI from "openai";
import { supabase } from "./supabase";
import type { Checkin } from "./supabase";

export const hasApiKey = Boolean(process.env.EXPO_PUBLIC_OPENAI_API_KEY);

function getClient(): OpenAI | null {
  const key = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key, dangerouslyAllowBrowser: true });
}

function localDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function fetchLast30DaysCheckins(): Promise<Checkin[]> {
  const fromDate = localDateStr(30);
  const { data } = await supabase
    .from("checkins")
    .select("*")
    .gte("data", fromDate)
    .order("data", { ascending: false });
  return (data ?? []) as Checkin[];
}

function formatCheckins(checkins: Checkin[]): string {
  if (checkins.length === 0) return "Nenhum check-in registrado ainda.";
  return checkins
    .map((c) => {
      const meals = [
        c.pre_treino_dieta,
        c.cafe_dieta,
        c.almoco_dieta,
        c.lanche_dieta,
        c.janta_dieta,
      ].filter(Boolean).length;
      return `${c.data}: treinou=${c.treinou ? "sim" : "não"}, dormiu7h=${c.dormiu_7h ? "sim" : "não"}, refeições=${meals}/5, energia=${c.energia_trabalho ?? "-"}/10, avanço="${c.avanco_dia ?? "-"}", inglês=${c.praticou_ingles ? "sim" : "não"}, linkedin=${c.post_linkedin ? "sim" : "não"}`;
    })
    .join("\n");
}

const SYSTEM_PROMPT = (checkinsData: string) =>
  `Você é o Bússola, mentor pessoal do Matheus. Você tem acesso ao histórico de check-ins dele dos últimos 30 dias. Seu papel é identificar padrões, dar feedback honesto, celebrar conquistas e ajudar a manter o foco nas metas. Responda sempre em português, de forma direta e humana, como um mentor de confiança.\n\nAqui estão os check-ins recentes:\n${checkinsData}`;

export type ChatMessage = { role: "user" | "assistant"; content: string };

export async function chatWithMentor(
  messages: ChatMessage[],
  checkinsData?: Checkin[]
): Promise<string> {
  const client = getClient();
  if (!client) throw new Error("NO_API_KEY");
  const checkins = checkinsData ?? (await fetchLast30DaysCheckins());
  const systemPrompt = SYSTEM_PROMPT(formatCheckins(checkins));
  const response = await client.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "system", content: systemPrompt }, ...messages],
    max_tokens: 600,
  });
  return response.choices[0]?.message?.content ?? "";
}

export async function generateCheckinFeedback(
  checkin: Checkin,
  recentCheckins: Checkin[]
): Promise<string | null> {
  const client = getClient();
  if (!client) return null;
  const systemPrompt = SYSTEM_PROMPT(formatCheckins(recentCheckins));
  const meals = [
    checkin.pre_treino_dieta,
    checkin.cafe_dieta,
    checkin.almoco_dieta,
    checkin.lanche_dieta,
    checkin.janta_dieta,
  ].filter(Boolean).length;
  const userMsg = `Acabei de salvar meu check-in de ${checkin.data}. Treinou: ${checkin.treinou ? "sim" : "não"}. Dormiu 7h: ${checkin.dormiu_7h ? "sim" : "não"}. Refeições na dieta: ${meals}/5. Energia: ${checkin.energia_trabalho}/10. Avanço: "${checkin.avanco_dia ?? "não informado"}". Responda em JSON com dois campos: "feedback" (3-5 linhas diretas sobre o dia, pontos positivos e o que melhorar) e "palavra_do_dia" (uma única palavra ou frase curtíssima que resume a essência do dia — ex: "Consistência", "Dia sólido", "Recarregar"). Só JSON, sem markdown.`;
  const response = await client.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMsg },
    ],
    response_format: { type: "json_object" },
    max_tokens: 400,
  });
  const raw = response.choices[0]?.message?.content ?? null;
  if (!raw) return null;
  let feedback: string | null = null;
  let palavraDoDia: string | null = null;
  try {
    const parsed = JSON.parse(raw) as { feedback?: string; palavra_do_dia?: string };
    feedback = parsed.feedback ?? null;
    palavraDoDia = parsed.palavra_do_dia ?? null;
  } catch {
    feedback = raw;
  }
  if (feedback) {
    await supabase.from("reflexoes").insert({
      tipo: "feedback_ia",
      data: checkin.data,
      respostas: { feedback, palavra_do_dia: palavraDoDia, source: "auto_checkin" },
    });
  }
  return feedback;
}
