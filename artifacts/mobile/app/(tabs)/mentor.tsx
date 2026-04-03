import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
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
import {
  fetchMentorMessages,
  sendChatMessage,
  type MentorMessage,
} from "@/lib/mentor-api";
import { onMentorRefresh } from "@/lib/mentor-refresh";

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

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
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
        <Text style={[bubbleStyles.content, { color: isUser ? "#fff" : colors.text }]}>
          {msg.content}
        </Text>
        <Text style={[bubbleStyles.time, { color: isUser ? "rgba(255,255,255,0.6)" : colors.textMuted }]}>
          {formatTime(msg.timestamp)}
        </Text>
      </View>
    </View>
  );
}

const bubbleStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginBottom: 12, paddingHorizontal: 16 },
  rowUser: { flexDirection: "row-reverse" },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  avatarEmoji: { fontSize: 16 },
  bubble: { maxWidth: "78%", borderRadius: 16, padding: 12, gap: 4 },
  content: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  time: { fontSize: 10, fontFamily: "Inter_400Regular", textAlign: "right" },
});

const systemStyles = StyleSheet.create({
  wrap: { alignItems: "center", marginBottom: 12, paddingHorizontal: 32 },
  text: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
});

function mentorMessagesToUI(msgs: MentorMessage[]): UIMessage[] {
  const result: UIMessage[] = [];
  for (const m of msgs) {
    if (m.trigger_type === "chat" && m.user_message) {
      result.push({
        id: `u-${m.id}`,
        role: "user",
        content: m.user_message,
        timestamp: m.created_at,
      });
    }
    result.push({
      id: `a-${m.id}`,
      role: "assistant",
      content: m.assistant_message,
      timestamp: m.created_at,
    });
  }
  return result;
}

export default function MentorScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const TAB_BAR_HEIGHT = isWeb ? 84 : 49;
  const BOTTOM_OFFSET = TAB_BAR_HEIGHT + (isWeb ? 0 : insets.bottom);

  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [chatHistory, setChatHistory] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const flatRef = useRef<FlatList<UIMessage>>(null);

  const load = useCallback(async () => {
    setHistoryLoading(true);
    const msgs = await fetchMentorMessages(30);
    console.log(`[Mentor] loaded ${msgs.length} messages from API`);
    const reversed = [...msgs].reverse();
    const ui = mentorMessagesToUI(reversed);

    const welcome: UIMessage = {
      id: "welcome",
      role: "system",
      content: ui.length > 0
        ? `— Histórico do Mentor Bússola —`
        : "Salve um check-in ou envie uma mensagem para começar.",
      timestamp: new Date().toISOString(),
    };

    if (ui.length > 0) {
      const dateLabel: UIMessage = {
        id: `date-${reversed[0]?.id}`,
        role: "system",
        content: `Último feedback: ${formatDate(reversed[reversed.length - 1]?.created_at ?? "")}`,
        timestamp: new Date().toISOString(),
      };
      setMessages([welcome, dateLabel, ...ui]);
      setChatHistory(
        ui
          .filter((m) => m.role !== "system")
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }))
      );
    } else {
      setMessages([welcome]);
      setChatHistory([]);
    }
    setHistoryLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const unsubscribe = onMentorRefresh(() => {
      console.log("[Mentor] refresh signal received — reloading messages");
      load();
    });
    return unsubscribe;
  }, [load]);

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

    const newHistory = [...chatHistory, { role: "user" as const, content: text }];
    setMessages((prev) => [...prev, userMsg]);
    setChatHistory(newHistory);
    setInput("");
    setIsLoading(true);
    scrollToBottom();

    try {
      const result = await sendChatMessage(text, chatHistory);

      const assistantMsg: UIMessage = {
        id: result ? `a-${result.id}` : `a-${Date.now()}`,
        role: "assistant",
        content: result?.reply ?? "Desculpe, não consegui processar sua mensagem. Tente novamente.",
        timestamp: result?.created_at ?? new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setChatHistory([...newHistory, { role: "assistant", content: assistantMsg.content }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: "Desculpe, ocorreu um erro ao conectar com o Mentor. Tente novamente.",
          timestamp: new Date().toISOString(),
        },
      ]);
    }

    setIsLoading(false);
    scrollToBottom();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={BOTTOM_OFFSET}
    >
      <View
        style={[
          styles.header,
          { paddingTop: isWeb ? 64 : insets.top + 16, backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={[styles.headerAvatar, { backgroundColor: colors.tint + "1A" }]}>
            <Text style={styles.headerEmoji}>🧭</Text>
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Mentor Bússola</Text>
            <Text style={[styles.headerSub, { color: colors.success }]}>● Online</Text>
          </View>
        </View>
        <TouchableOpacity onPress={load} style={styles.refreshBtn}>
          <Feather name="refresh-cw" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {historyLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={colors.tint} />
        </View>
      ) : (
        <FlatList
          ref={flatRef}
          data={messages}
          keyExtractor={(m) => m.id}
          style={styles.messagesFlex}
          contentContainerStyle={[styles.messagesList, { paddingBottom: 16 }]}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
          renderItem={({ item }) => <MessageBubble msg={item} colors={colors} />}
          ListFooterComponent={
            isLoading ? (
              <View style={styles.typingRow}>
                <View style={[styles.typingBubble, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <ActivityIndicator size="small" color={colors.tint} />
                  <Text style={[styles.typingText, { color: colors.textMuted }]}>Bússola está pensando...</Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

      <View
        style={[
          styles.inputBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: 8, marginBottom: BOTTOM_OFFSET },
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Digite sua mensagem..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
          multiline
          maxLength={1000}
          onSubmitEditing={sendMessage}
          returnKeyType="send"
          blurOnSubmit={false}
        />
        <TouchableOpacity
          onPress={sendMessage}
          disabled={!input.trim() || isLoading}
          style={[styles.sendBtn, { backgroundColor: !input.trim() || isLoading ? colors.surfaceSecondary : colors.tint }]}
        >
          <Feather name="send" size={18} color={!input.trim() || isLoading ? colors.textMuted : "#fff"} />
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
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  headerEmoji: { fontSize: 20 },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 12, fontFamily: "Inter_500Medium" },
  refreshBtn: { padding: 8 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  messagesFlex: { flex: 1 },
  messagesList: { paddingTop: 12 },
  typingRow: { paddingHorizontal: 16, marginBottom: 8 },
  typingBubble: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, alignSelf: "flex-start", maxWidth: "78%" },
  typingText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 10, paddingHorizontal: 12, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, fontFamily: "Inter_400Regular", maxHeight: 100, lineHeight: 20 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
