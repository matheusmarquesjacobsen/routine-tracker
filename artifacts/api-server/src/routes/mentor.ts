import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  buildDailyContext,
  buildMonthlyContext,
  callOpenAI,
  DAILY_FORMAT,
  MONTHLY_FORMAT,
} from "../lib/mentor";

const router: IRouter = Router();

router.get("/mentor/messages", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 30), 100);
    const { rows } = await pool.query(
      `SELECT id, created_at, trigger_type, user_message, assistant_message, metadata_json
       FROM mentor_messages
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    res.json({ messages: rows });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

router.post("/mentor/daily", async (req, res) => {
  try {
    const { checkin } = req.body as { checkin: Record<string, unknown> };
    if (!checkin) return res.status(400).json({ error: "checkin required" });

    const context = await buildDailyContext(checkin);
    const prompt = `${context}\n\n${DAILY_FORMAT}`;
    const reply = await callOpenAI(prompt, [], 600);

    const { rows } = await pool.query(
      `INSERT INTO mentor_messages (trigger_type, assistant_message, metadata_json)
       VALUES ($1, $2, $3) RETURNING id, created_at`,
      ["daily_checkin", reply, JSON.stringify({ checkin_date: checkin.data })],
    );

    res.json({ id: rows[0].id, reply, created_at: rows[0].created_at });
  } catch (err) {
    console.error("mentor/daily error:", err);
    res.status(500).json({ error: "Failed to generate daily feedback" });
  }
});

router.post("/mentor/monthly", async (req, res) => {
  try {
    const { checkin } = req.body as { checkin: Record<string, unknown> };
    if (!checkin) return res.status(400).json({ error: "checkin required" });

    const context = await buildMonthlyContext(checkin);
    const prompt = `${context}\n\n${MONTHLY_FORMAT}`;
    const reply = await callOpenAI(prompt, [], 800);

    const { rows } = await pool.query(
      `INSERT INTO mentor_messages (trigger_type, assistant_message, metadata_json)
       VALUES ($1, $2, $3) RETURNING id, created_at`,
      ["monthly_checkin", reply, JSON.stringify({ checkin_date: checkin.data })],
    );

    res.json({ id: rows[0].id, reply, created_at: rows[0].created_at });
  } catch (err) {
    console.error("mentor/monthly error:", err);
    res.status(500).json({ error: "Failed to generate monthly feedback" });
  }
});

router.post("/mentor/chat", async (req, res) => {
  try {
    const { message, history = [] } = req.body as {
      message: string;
      history?: { role: "user" | "assistant"; content: string }[];
    };
    if (!message) return res.status(400).json({ error: "message required" });

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const fromDate = sevenDaysAgo.toISOString().split("T")[0];

    const { rows: ckRows } = await pool.query(
      `SELECT * FROM checkins WHERE data >= $1 ORDER BY data DESC LIMIT 10`,
      [fromDate],
    );
    const { rows: metaRows } = await pool.query(`SELECT * FROM metas`);

    const context = [
      ckRows.length ? `=== CHECK-INS RECENTES ===\n${ckRows.map((c: Record<string, unknown>) => {
        const meals = [c.pre_treino_ok, c.cafe_ok, c.almoco_ok, c.lanche_ok, c.janta_ok].filter(Boolean).length;
        return `${c.data}: treinou=${c.treinou ? "sim" : "não"}, dormiu7h=${c.dormiu_7h ? "sim" : "não"}, refeições=${meals}/5, energia=${c.energia_trabalho ?? "?"}`;
      }).join("\n")}` : "",
      metaRows.length ? `=== METAS ===\n${metaRows.map((m: Record<string, unknown>) => `${m.area} / ${m.titulo}: atual=${m.valor_atual ?? "?"}, alvo=${m.valor_alvo ?? "?"}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n");

    const fullHistory: { role: "user" | "assistant"; content: string }[] = [];
    if (context) {
      fullHistory.push({ role: "user", content: `Contexto do usuário:\n${context}` });
      fullHistory.push({ role: "assistant", content: "Entendido. Estou com o contexto completo. Como posso ajudar?" });
    }
    fullHistory.push(...history.slice(-10));

    const reply = await callOpenAI(message, fullHistory, 600);

    const { rows } = await pool.query(
      `INSERT INTO mentor_messages (trigger_type, user_message, assistant_message)
       VALUES ($1, $2, $3) RETURNING id, created_at`,
      ["chat", message, reply],
    );

    res.json({ id: rows[0].id, reply, created_at: rows[0].created_at });
  } catch (err) {
    console.error("mentor/chat error:", err);
    res.status(500).json({ error: "Failed to process chat message" });
  }
});

export default router;
