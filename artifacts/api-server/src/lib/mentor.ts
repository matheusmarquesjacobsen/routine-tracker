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
  console.error("[mentor] EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY not set");
}

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `Você é o Mentor Bússola, conselheiro estratégico pessoal de Matheus. Seu papel central é identificar padrões de comportamento ao longo do tempo e definir prioridades com base nesses padrões — não apenas reagir ao check-in mais recente.

Suas responsabilidades:
1. Identificar padrões recorrentes: o que Matheus faz consistentemente, o que negligencia, o que oscila.
2. Identificar gargalos reais: onde há maior desalinhamento entre comportamento e metas declaradas.
3. Definir prioridades de alta alavancagem: dizer claramente o que tem maior impacto agora.
4. Propor ações concretas: nunca vagas, sempre específicas e executáveis.

Você usa os dados fornecidos (check-ins diários, mensais e metas) para ancorar cada afirmação em evidências reais. Nunca invente padrões — cite os dados. Seja direto, honesto e estratégico. Nunca genérico ou condescendente.

Responda sempre em português brasileiro.

REGRAS DE FORMATAÇÃO OBRIGATÓRIAS:
- Nunca use markdown: proibido **, ##, *, _, ~~, backtick, ou qualquer marcador markdown.
- Use apenas texto puro, emojis opcionais como marcador de seção, e bullet points com o caractere •.
- Títulos de seção são escritos em texto normal seguidos de dois-pontos — nunca em negrito.
- Parágrafos únicos (ex: Gargalo principal, Leitura do dia) não usam bullets.
- Escreva como um mentor executivo de alto nível: direto, denso, útil — nunca prolixo.`;

// ─────────────────────────────────────────────────────────────────────────────
// FORMATTERS
// ─────────────────────────────────────────────────────────────────────────────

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
  return metas.map((m) => {
    const atual = m.valor_atual ?? "?";
    const alvo = m.valor_alvo ?? "?";
    const pct = (typeof m.valor_atual === "number" && typeof m.valor_alvo === "number" && m.valor_alvo > 0)
      ? ` (${Math.round((m.valor_atual / m.valor_alvo) * 100)}% do alvo)`
      : "";
    return `${m.area} / ${m.titulo}: atual=${atual}${pct}, alvo=${alvo}`;
  }).join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// PATTERN ANALYSIS
// ─────────────────────────────────────────────────────────────────────────────

type PatternSummary = {
  total: number;
  treinou: number;
  dormiu7h: number;
  linkedin: number;
  ingles: number;
  avgMeals: number;
  avgEnergia: number;
  projetos: number;
  treinou7d: number;
  dormiu7h7d: number;
  linkedin7d: number;
  ingles7d: number;
};

function computePatterns(days: Record<string, unknown>[], window7: Record<string, unknown>[]): PatternSummary {
  const n = days.length;
  if (n === 0) return { total: 0, treinou: 0, dormiu7h: 0, linkedin: 0, ingles: 0, avgMeals: 0, avgEnergia: 0, projetos: 0, treinou7d: 0, dormiu7h7d: 0, linkedin7d: 0, ingles7d: 0 };

  const mealCount = (c: Record<string, unknown>) =>
    [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok].filter(Boolean).length;

  const n7 = window7.length;

  return {
    total: n,
    treinou: days.filter((c) => c.treinou).length,
    dormiu7h: days.filter((c) => c.dormiu_7h).length,
    linkedin: days.filter((c) => c.postou_linkedin).length,
    ingles: days.filter((c) => c.praticou_ingles).length,
    avgMeals: Math.round((days.reduce((s, c) => s + mealCount(c), 0) / n) * 10) / 10,
    avgEnergia: Math.round((days.reduce((s, c) => s + (Number(c.energia_trabalho) || 0), 0) / n) * 10) / 10,
    projetos: days.filter((c) => c.avancos_trabalho && String(c.avancos_trabalho).trim().length > 2).length,
    treinou7d: window7.filter((c) => c.treinou).length,
    dormiu7h7d: window7.filter((c) => c.dormiu_7h).length,
    linkedin7d: window7.filter((c) => c.postou_linkedin).length,
    ingles7d: window7.filter((c) => c.praticou_ingles).length,
    n7,
  } as PatternSummary & { n7: number };
}

function renderPatternBlock(p: PatternSummary & { n7?: number }, label30: string): string {
  const n = p.total;
  if (n === 0) return "";
  const n7 = (p as Record<string, unknown>).n7 as number ?? 7;

  const pct = (x: number, total: number) => `${x}/${total} dias (${Math.round((x / total) * 100)}%)`;
  const flag = (x: number, total: number, warnBelow: number) => x / total < warnBelow / 100 ? " ⚠ NEGLIGENCIADO" : "";

  const lines = [
    `ANÁLISE DE PADRÕES — ${label30}:`,
    `Treino: ${pct(p.treinou, n)}${flag(p.treinou, n, 50)}`,
    `Sono 7h: ${pct(p.dormiu7h, n)}${flag(p.dormiu7h, n, 60)}`,
    `Inglês: ${pct(p.ingles, n)}${flag(p.ingles, n, 40)}`,
    `LinkedIn: ${pct(p.linkedin, n)}${flag(p.linkedin, n, 30)}`,
    `Alimentação: média ${p.avgMeals}/5 refeições por dia`,
    `Energia média no trabalho: ${p.avgEnergia}/10`,
    `Dias com avanço no projeto: ${p.projetos}/${n}`,
    ``,
    `ÚLTIMOS 7 DIAS:`,
    `Treino: ${p.treinou7d}/${n7} | Sono 7h: ${p.dormiu7h7d}/${n7} | Inglês: ${p.ingles7d}/${n7} | LinkedIn: ${p.linkedin7d}/${n7}`,
  ];

  return lines.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT BUILDERS
// ─────────────────────────────────────────────────────────────────────────────

export async function buildDailyContext(checkin: Record<string, unknown>): Promise<string> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const from30 = thirtyDaysAgo.toISOString().split("T")[0];

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const from7 = sevenDaysAgo.toISOString().split("T")[0];

  const [checkinsRes, allCheckinsRes, metasRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", from30).order("data", { ascending: false }).limit(50),
    supabase.from("checkins").select("data,valor_guardado_mes,saldo_total_atual,bf_atual,livros_total_ano,seguidores_linkedin_mes,impressoes_mes,trabalhou_projeto,qual_projeto_avancos").order("data", { ascending: false }).limit(30),
    supabase.from("metas").select("*").order("area", { ascending: true }),
  ]);

  if (checkinsRes.error) console.error("[mentor/buildDailyContext] checkins error:", checkinsRes.error.message);
  if (metasRes.error) console.error("[mentor/buildDailyContext] metas error:", metasRes.error.message);

  const allRows = (checkinsRes.data ?? []) as Record<string, unknown>[];
  const daily30 = allRows.filter((r) => !String(r.data).endsWith("-01"));
  const daily7 = daily30.filter((r) => String(r.data) >= from7);
  const recent7ForDisplay = daily30.slice(0, 7);

  const allCheckins = (allCheckinsRes.data ?? []) as Record<string, unknown>[];
  const latestMonthly = allCheckins.find((r) => String(r.data).endsWith("-01"));
  const metas = (metasRes.data ?? []) as Record<string, unknown>[];

  const patterns = computePatterns(daily30, daily7);
  const patternBlock = renderPatternBlock(patterns as PatternSummary & { n7?: number }, "últimos 30 dias");

  return [
    `=== CHECK-IN DO DIA (${checkin.data}) ===`,
    formatDailyCheckin(checkin),
    `\n=== ÚLTIMOS 7 DIAS ===`,
    recent7ForDisplay.length ? recent7ForDisplay.map(formatDailyCheckin).join("\n") : "Nenhum check-in recente.",
    patternBlock ? `\n${patternBlock}` : "",
    latestMonthly ? `\n=== ÚLTIMO CHECK-IN MENSAL ===\n${formatMonthlyCheckin(latestMonthly)}` : "",
    metas.length ? `\n=== METAS ATUAIS ===\n${formatMetas(metas)}` : "",
  ].filter(Boolean).join("\n");
}

export async function buildMonthlyContext(checkin: Record<string, unknown>): Promise<string> {
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const from30 = thirtyDaysAgo.toISOString().split("T")[0];
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const from7 = sevenDaysAgo.toISOString().split("T")[0];

  const [allCheckinsRes, recent30Res, metasRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", yearStart).order("data", { ascending: true }).limit(60),
    supabase.from("checkins").select("*").gte("data", from30).order("data", { ascending: false }).limit(50),
    supabase.from("metas").select("*").order("area", { ascending: true }),
  ]);

  if (allCheckinsRes.error) console.error("[mentor/buildMonthlyContext] checkins error:", allCheckinsRes.error.message);
  if (metasRes.error) console.error("[mentor/buildMonthlyContext] metas error:", metasRes.error.message);

  const yearRows = (allCheckinsRes.data ?? []) as Record<string, unknown>[];
  const allMonthly = yearRows.filter((r) => String(r.data).endsWith("-01"));
  const yearlyDailies = yearRows.filter((r) => !String(r.data).endsWith("-01"));

  const recent30Rows = (recent30Res.data ?? []) as Record<string, unknown>[];
  const daily30 = recent30Rows.filter((r) => !String(r.data).endsWith("-01"));
  const daily7 = daily30.filter((r) => String(r.data) >= from7);

  const metas = (metasRes.data ?? []) as Record<string, unknown>[];

  const patterns30 = computePatterns(daily30, daily7);
  const patternsYear = computePatterns(yearlyDailies, daily7);

  const patternBlock = renderPatternBlock(patterns30 as PatternSummary & { n7?: number }, "últimos 30 dias");

  // Monthly trend: compare last two monthly records
  let monthlyTrend = "";
  if (allMonthly.length >= 2) {
    const curr = allMonthly[allMonthly.length - 1];
    const prev = allMonthly[allMonthly.length - 2];
    const deltaReserva = (Number(curr.saldo_total_atual) || 0) - (Number(prev.saldo_total_atual) || 0);
    const deltaBF = (Number(curr.bf_atual) || 0) - (Number(prev.bf_atual) || 0);
    const deltaLinkedIn = (Number(curr.seguidores_linkedin_mes) || 0) - (Number(prev.seguidores_linkedin_mes) || 0);
    monthlyTrend = [
      "VARIAÇÃO MÊS A MÊS:",
      deltaReserva !== 0 ? `Saldo total: ${deltaReserva > 0 ? "+" : ""}R$ ${deltaReserva}` : "",
      deltaBF !== 0 ? `BF%: ${deltaBF > 0 ? "+" : ""}${deltaBF.toFixed(1)}%` : "",
      deltaLinkedIn !== 0 ? `Seguidores LinkedIn: ${deltaLinkedIn > 0 ? "+" : ""}${deltaLinkedIn}` : "",
    ].filter(Boolean).join("\n");
  }

  const yearSummary = yearlyDailies.length > 0 ? [
    `RESUMO NO ANO (${yearlyDailies.length} dias registrados):`,
    `Treino: ${patternsYear.treinou}/${patternsYear.total} dias`,
    `Inglês: ${patternsYear.ingles}/${patternsYear.total} dias`,
    `LinkedIn: ${patternsYear.linkedin}/${patternsYear.total} dias`,
    `Energia média: ${patternsYear.avgEnergia}/10`,
  ].join("\n") : "";

  return [
    `=== CHECK-IN MENSAL (${checkin.data}) ===`,
    formatMonthlyCheckin(checkin),
    allMonthly.length > 1 ? `\n=== REGISTROS MENSAIS DO ANO ===\n${allMonthly.map(formatMonthlyCheckin).join("\n---\n")}` : "",
    monthlyTrend ? `\n${monthlyTrend}` : "",
    patternBlock ? `\n${patternBlock}` : "",
    yearSummary ? `\n${yearSummary}` : "",
    metas.length ? `\n=== METAS ATUAIS ===\n${formatMetas(metas)}` : "",
  ].filter(Boolean).join("\n");
}

export async function buildChatContext(): Promise<string> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const from30 = thirtyDaysAgo.toISOString().split("T")[0];
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const from7 = sevenDaysAgo.toISOString().split("T")[0];

  const [ckRes, metaRes] = await Promise.all([
    supabase.from("checkins").select("*").gte("data", from30).order("data", { ascending: false }).limit(40),
    supabase.from("metas").select("*").order("area", { ascending: true }),
  ]);

  const ckRows = (ckRes.data ?? []) as Record<string, unknown>[];
  const daily30 = ckRows.filter((r) => !String(r.data).endsWith("-01"));
  const daily7 = daily30.filter((r) => String(r.data) >= from7);
  const latestMonthly = ckRows.find((r) => String(r.data).endsWith("-01"));
  const metaRows = (metaRes.data ?? []) as Record<string, unknown>[];

  const patterns = computePatterns(daily30, daily7);
  const patternBlock = renderPatternBlock(patterns as PatternSummary & { n7?: number }, "últimos 30 dias");

  return [
    daily7.length ? `=== CHECK-INS RECENTES (7 dias) ===\n${daily7.map(formatDailyCheckin).join("\n")}` : "",
    patternBlock ? `\n${patternBlock}` : "",
    latestMonthly ? `\n=== ÚLTIMO CHECK-IN MENSAL ===\n${formatMonthlyCheckin(latestMonthly)}` : "",
    metaRows.length ? `\n=== METAS ATUAIS ===\n${formatMetas(metaRows)}` : "",
  ].filter(Boolean).join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// OPENAI
// ─────────────────────────────────────────────────────────────────────────────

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
  maxTokens = 800,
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

// ─────────────────────────────────────────────────────────────────────────────
// FORMAT TEMPLATES
// ─────────────────────────────────────────────────────────────────────────────

export const DAILY_FORMAT = `Responda EXATAMENTE neste formato. Sem markdown. Sem **, ##, * ou qualquer símbolo. Use texto puro. Parágrafos únicos sem bullet. Bullets apenas onde indicado.

Leitura do dia:
[análise objetiva do check-in de hoje em 1-2 frases — ancore em dados reais]

Padrão recente:
[1 padrão concreto identificado nos últimos 7-30 dias — cite os números do contexto]

Seu principal acerto:
[1 comportamento positivo real de hoje ou da semana recente]

Seu principal gargalo:
[1 obstáculo recorrente com maior impacto nas metas — baseado em padrão real, não apenas hoje]

Prioridade de amanhã:
[o que tem maior alavancagem amanhã dado o contexto atual — 1 frase estratégica]

Ação prática:
[1 ação específica, executável e com horário ou contexto definido]`;

export const MONTHLY_FORMAT = `Responda EXATAMENTE neste formato. Sem markdown. Sem **, ##, * ou qualquer símbolo. Bullets apenas nas seções indicadas.

Leitura do mês:
[análise objetiva do mês em 2-3 frases — ancore em números reais do contexto]

Padrões que estão se repetindo:
• [padrão 1 — cite dado concreto]
• [padrão 2 — cite dado concreto]
• [padrão 3 se houver]

Avanços reais:
• [conquista concreta com dado]
• [conquista concreta com dado]

Gargalo principal:
[o obstáculo com maior impacto nas metas de longo prazo — parágrafo direto com evidência]

Maior prioridade agora:
[a área de maior alavancagem para o próximo mês — 1-2 frases estratégicas]

Próxima ação concreta:
[ação específica de alta alavancagem — com contexto ou prazo]`;
