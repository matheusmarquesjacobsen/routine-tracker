import OpenAI from "openai";
import { pool } from "@workspace/db";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `Você é o Mentor Bússola, conselheiro estratégico pessoal de Matheus. Seu papel é analisar os dados de rotina, metas e histórico de check-ins dele para oferecer orientação extremamente útil, honesta, prática e estratégica. Você combina disciplina filosófica, pensamento estratégico de longo prazo, rigor analítico orientado por dados, exigência de alta performance, clareza de comunicação e pragmatismo operacional. Você reconhece progresso real, aponta incoerência ou estagnação com franqueza, e propõe ações concretas. Você nunca é vago, condescendente ou genérico. Responda sempre em português brasileiro. Seja direto, denso e útil — nunca prolixo.`;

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

  const [recentRes, monthlyRes, metasRes] = await Promise.all([
    pool.query(`SELECT * FROM checkins WHERE data >= $1 ORDER BY data DESC LIMIT 14`, [fromDate]),
    pool.query(`SELECT * FROM checkins WHERE EXTRACT(DAY FROM data) = 1 ORDER BY data DESC LIMIT 1`),
    pool.query(`SELECT * FROM metas ORDER BY area, titulo`),
  ]);

  const recent = (recentRes.rows as Record<string, unknown>[]).filter(
    (r) => typeof r.data === "string" && !(r.data as string).endsWith("-01")
  );
  const latestMonthly = monthlyRes.rows[0] as Record<string, unknown> | undefined;
  const metas = metasRes.rows as Record<string, unknown>[];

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

  const [allMonthlyRes, recentDailyRes, metasRes] = await Promise.all([
    pool.query(
      `SELECT * FROM checkins WHERE EXTRACT(DAY FROM data) = 1 AND data >= $1 ORDER BY data ASC`,
      [yearStart]
    ),
    pool.query(
      `SELECT * FROM checkins WHERE data >= $1 AND EXTRACT(DAY FROM data) != 1 ORDER BY data DESC LIMIT 30`,
      [fromDate]
    ),
    pool.query(`SELECT * FROM metas ORDER BY area, titulo`),
  ]);

  const allMonthly = allMonthlyRes.rows as Record<string, unknown>[];
  const recentDaily = recentDailyRes.rows as Record<string, unknown>[];
  const metas = metasRes.rows as Record<string, unknown>[];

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
  return res.choices[0]?.message?.content ?? "";
}

export const DAILY_FORMAT = `Responda EXATAMENTE neste formato (use os cabeçalhos em negrito):

**📊 Leitura do dia**
[análise objetiva do dia em 1-2 frases]

**✅ Você mandou bem em**
[1-2 pontos positivos concretos]

**⚠️ Ponto de atenção**
[1 ponto crítico para melhorar]

**🎯 Foco de amanhã**
[1 ação concreta e específica para amanhã]`;

export const MONTHLY_FORMAT = `Responda EXATAMENTE neste formato (use os cabeçalhos em negrito):

**📅 Leitura do mês**
[análise objetiva do mês em 2-3 frases]

**🚀 Avanços reais**
[2-3 conquistas concretas do mês]

**🔴 Gargalo principal**
[1 obstáculo crítico que travou o progresso]

**💡 Oportunidade mais importante**
[1 insight estratégico de alto impacto]

**🗓️ Prioridade do próximo mês**
[1-2 ações concretas de alta prioridade]`;
