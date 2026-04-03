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
    const res = await fetch(`${BASE}/messages?limit=${limit}`);
    if (!res.ok) return [];
    const json = await res.json() as { messages: MentorMessage[] };
    return json.messages ?? [];
  } catch {
    return [];
  }
}

export async function triggerDailyMentor(
  checkin: Record<string, unknown>,
): Promise<{ id: string; reply: string; created_at: string } | null> {
  try {
    const res = await fetch(`${BASE}/daily`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkin }),
    });
    if (!res.ok) return null;
    return res.json() as Promise<{ id: string; reply: string; created_at: string }>;
  } catch {
    return null;
  }
}

export async function triggerMonthlyMentor(
  checkin: Record<string, unknown>,
): Promise<{ id: string; reply: string; created_at: string } | null> {
  try {
    const res = await fetch(`${BASE}/monthly`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkin }),
    });
    if (!res.ok) return null;
    return res.json() as Promise<{ id: string; reply: string; created_at: string }>;
  } catch {
    return null;
  }
}

export async function sendChatMessage(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
): Promise<{ id: string; reply: string; created_at: string } | null> {
  try {
    const res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history }),
    });
    if (!res.ok) return null;
    return res.json() as Promise<{ id: string; reply: string; created_at: string }>;
  } catch {
    return null;
  }
}
