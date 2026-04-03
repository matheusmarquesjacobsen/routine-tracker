import { Router, type IRouter } from "express";
import {
  buildDailyContext,
  buildMonthlyContext,
  buildChatContext,
  callOpenAI,
  pool,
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
  console.log("[mentor/daily] request received, checkin_date=", req.body?.checkin?.data);
  try {
    const { checkin } = req.body as { checkin: Record<string, unknown> };
    if (!checkin) {
      console.error("[mentor/daily] missing checkin in request body");
      return res.status(400).json({ error: "checkin required" });
    }

    if (!process.env.OPENAI_API_KEY) {
      console.error("[mentor/daily] OPENAI_API_KEY is not set — cannot call OpenAI");
      return res.status(500).json({ error: "OPENAI_API_KEY not configured" });
    }

    console.log("[mentor/daily] building context...");
    const context = await buildDailyContext(checkin);
    const prompt = `${context}\n\n${DAILY_FORMAT}`;

    console.log("[mentor/daily] calling OpenAI...");
    const reply = await callOpenAI(prompt, [], 800);
    console.log("[mentor/daily] OpenAI responded, reply length=", reply.length);

    const { rows } = await pool.query(
      `INSERT INTO mentor_messages (trigger_type, assistant_message, metadata_json)
       VALUES ($1, $2, $3) RETURNING id, created_at`,
      ["daily_checkin", reply, JSON.stringify({ checkin_date: checkin.data })],
    );
    console.log("[mentor/daily] message inserted, id=", rows[0].id);

    res.json({ id: rows[0].id, reply, created_at: rows[0].created_at });
  } catch (err) {
    console.error("[mentor/daily] error:", err);
    res.status(500).json({ error: "Failed to generate daily feedback" });
  }
});

router.post("/mentor/monthly", async (req, res) => {
  try {
    const { checkin } = req.body as { checkin: Record<string, unknown> };
    if (!checkin) return res.status(400).json({ error: "checkin required" });

    const context = await buildMonthlyContext(checkin);
    const prompt = `${context}\n\n${MONTHLY_FORMAT}`;
    const reply = await callOpenAI(prompt, [], 1000);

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

    const context = await buildChatContext();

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
