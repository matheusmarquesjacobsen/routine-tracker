const BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/mentor`;

export type MentorMessage = {
  id: string;
  created_at: string;
  trigger_type: "daily_checkin" | "monthly_checkin" | "chat";
  user_message: string | null;
  assistant_message: string;
  metadata_json: Record<string, unknown> | null;
};

export async function fetchMentorMessages(limit = 30): Promise<MentorMessage[]> {
  try {
    const url = `${BASE}/messages?limit=${limit}`;
    console.log(`[mentor-api] fetchMentorMessages → GET ${url}`);
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[mentor-api] fetchMentorMessages failed: HTTP ${res.status}`);
      return [];
    }
    const json = await res.json() as { messages: MentorMessage[] };
    const msgs = json.messages ?? [];
    console.log(`[mentor-api] fetchMentorMessages → loaded ${msgs.length} messages`);
    return msgs;
  } catch (err) {
    console.error("[mentor-api] fetchMentorMessages error:", err);
    return [];
  }
}

export async function triggerDailyMentor(
  checkin: Record<string, unknown>,
): Promise<{ id: string; reply: string; created_at: string } | null> {
  const url = `${BASE}/daily`;
  console.log(`[mentor-api] triggerDailyMentor → POST ${url}`, { checkin_date: checkin.data });
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkin }),
    });
    console.log(`[mentor-api] triggerDailyMentor → HTTP ${res.status}`);
    if (!res.ok) {
      const text = await res.text().catch(() => "(no body)");
      console.error(`[mentor-api] triggerDailyMentor failed: HTTP ${res.status}`, text);
      return null;
    }
    const result = await res.json() as { id: string; reply: string; created_at: string };
    console.log(`[mentor-api] triggerDailyMentor → OK, message id=${result.id}`);
    return result;
  } catch (err) {
    console.error("[mentor-api] triggerDailyMentor network error:", err);
    return null;
  }
}

export async function triggerMonthlyMentor(
  checkin: Record<string, unknown>,
): Promise<{ id: string; reply: string; created_at: string } | null> {
  const url = `${BASE}/monthly`;
  console.log(`[mentor-api] triggerMonthlyMentor → POST ${url}`, { checkin_date: checkin.data });
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkin }),
    });
    console.log(`[mentor-api] triggerMonthlyMentor → HTTP ${res.status}`);
    if (!res.ok) {
      const text = await res.text().catch(() => "(no body)");
      console.error(`[mentor-api] triggerMonthlyMentor failed: HTTP ${res.status}`, text);
      return null;
    }
    const result = await res.json() as { id: string; reply: string; created_at: string };
    console.log(`[mentor-api] triggerMonthlyMentor → OK, message id=${result.id}`);
    return result;
  } catch (err) {
    console.error("[mentor-api] triggerMonthlyMentor network error:", err);
    return null;
  }
}

export async function sendChatMessage(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
): Promise<{ id: string; reply: string; created_at: string } | null> {
  const url = `${BASE}/chat`;
  console.log(`[mentor-api] sendChatMessage → POST ${url}`);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history }),
    });
    console.log(`[mentor-api] sendChatMessage → HTTP ${res.status}`);
    if (!res.ok) {
      const text = await res.text().catch(() => "(no body)");
      console.error(`[mentor-api] sendChatMessage failed: HTTP ${res.status}`, text);
      return null;
    }
    const result = await res.json() as { id: string; reply: string; created_at: string };
    console.log(`[mentor-api] sendChatMessage → OK, message id=${result.id}`);
    return result;
  } catch (err) {
    console.error("[mentor-api] sendChatMessage network error:", err);
    return null;
  }
}
