import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { pool } from "@workspace/db";

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "dummy",
});

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const supabase = createClient(supabaseUrl, supabaseKey);

if (!supabaseUrl || !supabaseKey) {
  console.error("[mentor] EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY not set — checkins/metas queries will fail");
}

const SYSTEM_PROMPT = `Você é o Mentor Bússola, conselheiro estratégico pessoal de Matheus. Seu papel é analisar os dados de rotina, metas e histórico de check-ins dele para oferecer orientação extremamente útil, honesta, prática e estratégica. Você combina disciplina filosófica, pensamento estratégico de longo prazo, rigor analítico orientado por dados, exigência de alta performance, clareza de comunicação e pragmatismo operacional. Você reconhece progresso real, aponta incoerência ou estagnação com franqueza, e propõe ações concretas. Você nunca é vago, condescendente ou genérico. Responda sempre em português brasileiro. Seja direto, denso e útil — nunca prolixo.

REGRAS DE FORMATAÇÃO OBRIGATÓRIAS:
- Nunca use markdown: proibido **, ##, *, _, ~~, backtick, ou qualquer marcador markdown.
- Use apenas texto puro, emojis opcionais como marcador de seção, e bullet points com o caractere •.
- Títulos de seção são escritos em texto normal seguidos de dois-pontos ou quebra de linha — nunca em negrito.
- Não use listas numeradas. Use • para listas.
- Escreva como um mentor executivo de alto nível: direto, estratégico, sem floreio e sem linguagem robótica.`;

function formatDailyCheckin(c: Record<string, unknown>): string {
  const meals = [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok].filter(Boolean).length;
  return [
    `${c.data}`,
    `treinou=${c.treinou ? "sim" : "não"}`,
    `dormiu7h=${c.dormiu_7h ? "sim" : "não"}`,
    `refeições=${meals}/5`,
    `energia=${c.energia_trabalho ?? "?"}`,
    `avanço="${c.avancos_trabalho ?? "-"}"`,
    `inglês=${c.praticou_ingles ? "sim" : "não"}`,
    `linkedin=${c.postou_linkedin ? "sim" : "não"}`,
  ].join(", ");
}

function formatMonthlyCheckin(c: Record<string, unknown>): string {
  return [
    `Mês: ${c.data}`,
    `Saldo guardado: R$ ${c.valor_guardado_mes ?? "-"}`,
    `Saldo total: R$ ${c.saldo_total_atual ?? "-"}`,
    `BF%: ${c.bf_atual ?? "-"}`,
    `Livros no ano: ${c.livros_total_ano ?? "-"}`,
    `Seguidores LinkedIn: ${c.seguidores_linkedin_mes ?? "-"}`,
    `Impressões LinkedIn: ${c.impressoes_mes ?? "-"}`,
    `Trabalhou em projeto: ${c.trabalhou_projeto ? "sim" : "não"}`,
    `Projeto: ${c.qual_projeto_avancos ?? "-"}`,
  ].join("\n");
}

function formatMetas(metas: Record<string, unknown>[]): string {
  if (!metas?.length) return "";
  return metas.map((m) => `${m.area} / ${m.titulo}: atual=${m.valor_atual ?? "?"}, alvo=${m.valor_alvo ?? "?"}`).join("\n");
}

export async function buildDailyContext(checkin: Record<string, unknown>): Promise<string> {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const fromDate = sevenDaysAgo.toISOString().split("T")[0];

  const [recentRes, allCheckinsRes, metasRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", fromDate).order("data", { ascending: false }).limit(20),
    supabase.from("checkins").select("data,valor_guardado_mes,saldo_total_atual,bf_atual,livros_total_ano,seguidores_linkedin_mes,impressoes_mes,trabalhou_projeto,qual_projeto_avancos").order("data", { ascending: false }).limit(30),
    supabase.from("metas").select("*").order("area", { ascending: true }),
  ]);

  const allRows = (recentRes.data ?? []) as Record<string, unknown>[];
  const recent = allRows.filter((r) => !String(r.data).endsWith("-01")).slice(0, 14);

  const allCheckins = (allCheckinsRes.data ?? []) as Record<string, unknown>[];
  const latestMonthly = allCheckins.find((r) => String(r.data).endsWith("-01"));

  const metas = (metasRes.data ?? []) as Record<string, unknown>[];

  if (recentRes.error) console.error("[mentor/buildDailyContext] checkins error:", recentRes.error.message);
  if (metasRes.error) console.error("[mentor/buildDailyContext] metas error:", metasRes.error.message);

  return [
    `=== CHECK-IN DO DIA (${checkin.data}) ===`,
    formatDailyCheckin(checkin),
    `\n=== CHECK-INS DOS ÚLTIMOS 7 DIAS ===`,
    recent.length ? recent.map(formatDailyCheckin).join("\n") : "Nenhum check-in recente.",
    latestMonthly ? `\n=== ÚLTIMO CHECK-IN MENSAL ===\n${formatMonthlyCheckin(latestMonthly)}` : "",
    metas.length ? `\n=== METAS ATUAIS ===\n${formatMetas(metas)}` : "",
  ].filter(Boolean).join("\n");
}

export async function buildMonthlyContext(checkin: Record<string, unknown>): Promise<string> {
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const fromDate = thirtyDaysAgo.toISOString().split("T")[0];

  const [allCheckinsRes, recentDailyRes, metasRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", yearStart).order("data", { ascending: true }).limit(50),
    supabase.from("checkins").select("*").gte("data", fromDate).order("data", { ascending: false }).limit(40),
    supabase.from("metas").select("*").order("area", { ascending: true }),
  ]);

  const allCheckinsRows = (allCheckinsRes.data ?? []) as Record<string, unknown>[];
  const allMonthly = allCheckinsRows.filter((r) => String(r.data).endsWith("-01"));

  const recentDailyRows = (recentDailyRes.data ?? []) as Record<string, unknown>[];
  const recentDaily = recentDailyRows.filter((r) => !String(r.data).endsWith("-01")).slice(0, 30);

  const metas = (metasRes.data ?? []) as Record<string, unknown>[];

  if (allCheckinsRes.error) console.error("[mentor/buildMonthlyContext] checkins error:", allCheckinsRes.error.message);
  if (metasRes.error) console.error("[mentor/buildMonthlyContext] metas error:", metasRes.error.message);

  const dailyStats = {
    total: recentDaily.length,
    treinou: recentDaily.filter((c) => c.treinou).length,
    dormiu7h: recentDaily.filter((c) => c.dormiu_7h).length,
    linkedin: recentDaily.filter((c) => c.postou_linkedin).length,
    ingles: recentDaily.filter((c) => c.praticou_ingles).length,
  };

  return [
    `=== CHECK-IN MENSAL (${checkin.data}) ===`,
    formatMonthlyCheckin(checkin),
    allMonthly.length > 1 ? `\n=== REGISTROS MENSAIS DO ANO ===\n${allMonthly.map(formatMonthlyCheckin).join("\n---\n")}` : "",
    `\n=== RESUMO DIÁRIO (ÚLTIMOS 30 DIAS) ===`,
    `De ${dailyStats.total} dias: treinou ${dailyStats.treinou}x, dormiu 7h ${dailyStats.dormiu7h}x, postou LinkedIn ${dailyStats.linkedin}x, praticou inglês ${dailyStats.ingles}x`,
    metas.length ? `\n=== METAS ATUAIS ===\n${formatMetas(metas)}` : "",
  ].filter(Boolean).join("\n");
}

export async function buildChatContext(): Promise<string> {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const fromDate = sevenDaysAgo.toISOString().split("T")[0];

  const [ckRes, metaRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", fromDate).order("data", { ascending: false }).limit(10),
    supabase.from("metas").select("*"),
  ]);

  const ckRows = (ckRes.data ?? []) as Record<string, unknown>[];
  const metaRows = (metaRes.data ?? []) as Record<string, unknown>[];

  return [
    ckRows.length ? `=== CHECK-INS RECENTES ===\n${ckRows.map(formatDailyCheckin).join("\n")}` : "",
    metaRows.length ? `=== METAS ===\n${metaRows.map((m) => `${m.area} / ${m.titulo}: atual=${m.valor_atual ?? "?"}, alvo=${m.valor_alvo ?? "?"}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`{1,3}[^`]*`{1,3}/g, "")
    .replace(/ {2,}$/gm, "")
    .trim();
}

export async function callOpenAI(
  userPrompt: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
  maxTokens = 700,
): Promise<string> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    { role: "user", content: userPrompt },
  ];
  const res = await openai.chat.completions.create({
    model: "gpt-4o",
    messages,
    max_tokens: maxTokens,
  });
  const raw = res.choices[0]?.message?.content ?? "";
  return stripMarkdown(raw);
}

export { pool };

export const DAILY_FORMAT = `Responda EXATAMENTE neste formato. Sem markdown. Sem **, ##, * ou qualquer símbolo de formatação. Use apenas texto puro e • apenas nas seções que são listas. As seções "Ponto de atenção" e "Foco de amanhã" são parágrafos únicos — sem bullet points.

📊 Leitura do dia
[análise objetiva do dia em 1-2 frases diretas]

Você mandou bem em:
• [ponto positivo concreto]
• [ponto positivo concreto]

Ponto de atenção:
[1 parágrafo direto com a observação crítica — sem bullet, sem lista]

Foco de amanhã:
[1 parágrafo com a ação específica e executável — sem bullet, sem lista]`;

export const MONTHLY_FORMAT = `Responda EXATAMENTE neste formato. Sem markdown. Sem **, ##, * ou qualquer símbolo de formatação. Use • apenas nas seções que são listas. As seções "Gargalo principal" e "Oportunidade mais importante" são parágrafos únicos — sem bullet points.

📅 Leitura do mês
[análise objetiva em 2-3 frases diretas]

Avanços reais:
• [conquista concreta do mês]
• [conquista concreta do mês]

Gargalo principal:
[1 parágrafo direto com o obstáculo crítico — sem bullet, sem lista]

Oportunidade mais importante:
[1 parágrafo com o insight estratégico de alto impacto — sem bullet, sem lista]

Prioridade do próximo mês:
• [ação de alta prioridade]
• [ação de alta prioridade]`;
