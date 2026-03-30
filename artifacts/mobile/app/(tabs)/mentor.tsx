import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "@/constants/colors";
import { chatWithMentor, fetchLast30DaysCheckins, hasApiKey } from "@/lib/ai";
import { supabase } from "@/lib/supabase";
import type { ChatMessage, } from "@/lib/ai";
import type { Reflexao } from "@/lib/supabase";

type UIMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function MessageBubble({ msg, colors }: { msg: UIMessage; colors: typeof Colors.light }) {
  const isUser = msg.role === "user";
  const isSystem = msg.role === "system";

  if (isSystem) {
    return (
      <View style={systemStyles.wrap}>
        <Text style={[systemStyles.text, { color: colors.textMuted }]}>{msg.content}</Text>
      </View>
    );
  }

  return (
    <View style={[bubbleStyles.row, isUser && bubbleStyles.rowUser]}>
      {!isUser && (
        <View style={[bubbleStyles.avatar, { backgroundColor: colors.tint + "22" }]}>
          <Text style={bubbleStyles.avatarEmoji}>🧭</Text>
        </View>
      )}
      <View
        style={[
          bubbleStyles.bubble,
          isUser
            ? { backgroundColor: colors.tint }
            : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        ]}
      >
        <Text
          style={[
            bubbleStyles.content,
            { color: isUser ? "#fff" : colors.text },
          ]}
        >
          {msg.content}
        </Text>
        <Text
          style={[
            bubbleStyles.time,
            { color: isUser ? "rgba(255,255,255,0.6)" : colors.textMuted },
          ]}
        >
          {formatTime(msg.timestamp)}
        </Text>
      </View>
    </View>
  );
}

const bubbleStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  rowUser: {
    flexDirection: "row-reverse",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarEmoji: {
    fontSize: 16,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  content: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  time: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
  },
});

const systemStyles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 32,
  },
  text: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});

function NoApiKeyBanner({ colors }: { colors: typeof Colors.light }) {
  return (
    <View style={[bannerStyles.wrap, { backgroundColor: colors.warningBg, borderColor: colors.warning }]}>
      <Feather name="alert-triangle" size={16} color={colors.warning} />
      <Text style={[bannerStyles.text, { color: colors.text }]}>
        Para ativar o Mentor IA, adicione sua chave <Text style={{ fontFamily: "Inter_700Bold" }}>EXPO_PUBLIC_OPENAI_API_KEY</Text> nas variáveis de ambiente.
      </Text>
    </View>
  );
}

const bannerStyles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    margin: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
});

export default function MentorScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const flatRef = useRef<FlatList<UIMessage>>(null);

  // Load past AI feedback from reflexoes on mount
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("reflexoes")
        .select("*")
        .eq("tipo", "feedback_ia")
        .order("data", { ascending: false })
        .limit(10);

      const historical: UIMessage[] = (data ?? [])
        .reverse()
        .map((r: Reflexao) => {
          const respostas = r.respostas as Record<string, string>;
          return {
            id: `h-${r.id}`,
            role: "assistant" as const,
            content: respostas?.feedback ?? JSON.stringify(r.respostas),
            timestamp: r.created_at,
          };
        })
        .filter((m: UIMessage) => m.content);

      const welcome: UIMessage = {
        id: "welcome",
        role: "system",
        content: historical.length > 0
          ? "— Últimos feedbacks do Mentor Bússola —"
          : "Olá! Sou o Bússola, seu mentor pessoal. Como posso ajudá-lo hoje?",
        timestamp: new Date().toISOString(),
      };

      setMessages(historical.length > 0 ? [welcome, ...historical] : [welcome]);
      setHistoryLoading(false);
    };
    load();
  }, []);

  const scrollToBottom = () => {
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg: UIMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    scrollToBottom();

    if (!hasApiKey) {
      const noKeyMsg: UIMessage = {
        id: `nk-${Date.now()}`,
        role: "assistant",
        content: "⚠️ A chave de API do OpenAI não está configurada. Adicione EXPO_PUBLIC_OPENAI_API_KEY para ativar o Mentor IA.",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, noKeyMsg]);
      setIsLoading(false);
      scrollToBottom();
      return;
    }

    try {
      const conversationHistory: ChatMessage[] = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      conversationHistory.push({ role: "user", content: text });

      const checkins = await fetchLast30DaysCheckins();
      const reply = await chatWithMentor(conversationHistory, checkins);

      const assistantMsg: UIMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: reply,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      // Save to reflexoes
      const today = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      await supabase.from("reflexoes").insert({
        tipo: "feedback_ia",
        data: today,
        respostas: { feedback: reply, source: "chat", user_message: text },
      });
    } catch (err: unknown) {
      const errorMsg: UIMessage = {
        id: `e-${Date.now()}`,
        role: "assistant",
        content: "Desculpe, ocorreu um erro ao conectar com o Mentor. Tente novamente.",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    }

    setIsLoading(false);
    scrollToBottom();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: isWeb ? 64 : insets.top + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={[styles.headerAvatar, { backgroundColor: colors.tint + "1A" }]}>
            <Text style={styles.headerEmoji}>🧭</Text>
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Mentor Bússola</Text>
            <Text style={[styles.headerSub, { color: colors.success }]}>
              {hasApiKey ? "● Online" : "● Configurar API"}
            </Text>
          </View>
        </View>
      </View>

      {!hasApiKey && <NoApiKeyBanner colors={colors} />}

      {/* Messages */}
      {historyLoading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          ref={flatRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={[
            styles.messagesList,
            { paddingBottom: insets.bottom + 80 },
          ]}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
          renderItem={({ item }) => <MessageBubble msg={item} colors={colors} />}
          ListFooterComponent={
            isLoading ? (
              <View style={styles.typingRow}>
                <View style={[styles.typingBubble, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <ActivityIndicator size="small" color={colors.tint} />
                  <Text style={[styles.typingText, { color: colors.textMuted }]}>
                    Bússola está pensando...
                  </Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

      {/* Input */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: isWeb ? 16 : insets.bottom + 8,
          },
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Mensagem para o Bússola..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
          ]}
          multiline
          maxLength={1000}
          onSubmitEditing={sendMessage}
          returnKeyType="send"
          blurOnSubmit={false}
        />
        <TouchableOpacity
          onPress={sendMessage}
          disabled={!input.trim() || isLoading}
          style={[
            styles.sendBtn,
            {
              backgroundColor:
                !input.trim() || isLoading ? colors.surfaceSecondary : colors.tint,
            },
          ]}
        >
          <Feather
            name="send"
            size={18}
            color={!input.trim() || isLoading ? colors.textMuted : "#fff"}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerEmoji: {
    fontSize: 20,
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  messagesList: {
    paddingTop: 12,
  },
  typingRow: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    alignSelf: "flex-start",
    maxWidth: "78%",
  },
  typingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    maxHeight: 100,
    lineHeight: 20,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
