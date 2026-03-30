import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { supabase } from "@/lib/supabase";
import type { CheckIn, Goal, Reflection } from "@/lib/supabase";

function localTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type JournalContextType = {
  goals: Goal[];
  reflections: Reflection[];
  todayReflection: Reflection | null;
  todayCheckIn: CheckIn | null;
  isLoading: boolean;
  error: string | null;
  addGoal: (title: string, description?: string, targetDate?: string) => Promise<void>;
  updateGoalStatus: (id: string, status: Goal["status"]) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  saveReflection: (content: string, mood: Reflection["mood"]) => Promise<void>;
  saveCheckIn: (completedCount: number, totalCount: number, notes?: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const JournalContext = createContext<JournalContextType | null>(null);

export function JournalProvider({ children }: { children: React.ReactNode }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reflections, setReflections] = useState<Reflection[]>([]);
  const [todayReflection, setTodayReflection] = useState<Reflection | null>(null);
  const [todayCheckIn, setTodayCheckIn] = useState<CheckIn | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (!mounted.current) return;
    setIsLoading(true);
    setError(null);
    const today = localTodayString();

    const [goalsRes, reflectionsRes, todayRefRes, todayCheckInRes] = await Promise.all([
      supabase
        .from("goals")
        .select("*")
        .in("status", ["active", "completed"])
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("reflections")
        .select("*")
        .order("date", { ascending: false })
        .limit(30),
      supabase
        .from("reflections")
        .select("*")
        .eq("date", today)
        .maybeSingle(),
      supabase
        .from("check_ins")
        .select("*")
        .eq("date", today)
        .maybeSingle(),
    ]);

    if (!mounted.current) return;

    if (goalsRes.error) setError(goalsRes.error.message);
    else setGoals((goalsRes.data ?? []) as Goal[]);

    if (reflectionsRes.data) setReflections(reflectionsRes.data as Reflection[]);
    if (todayRefRes.data) setTodayReflection(todayRefRes.data as Reflection);
    else setTodayReflection(null);

    if (todayCheckInRes.data) setTodayCheckIn(todayCheckInRes.data as CheckIn);
    else setTodayCheckIn(null);

    setIsLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const addGoal = useCallback(
    async (title: string, description?: string, targetDate?: string) => {
      const maxOrder = goals.length > 0
        ? Math.max(...goals.map((g) => g.sort_order))
        : -1;
      const { data, error: err } = await supabase
        .from("goals")
        .insert({
          title: title.trim(),
          description: description?.trim() || null,
          target_date: targetDate || null,
          status: "active",
          sort_order: maxOrder + 1,
        })
        .select()
        .single();
      if (err) { setError(err.message); return; }
      if (data) setGoals((prev) => [data as Goal, ...prev]);
    },
    [goals]
  );

  const updateGoalStatus = useCallback(async (id: string, status: Goal["status"]) => {
    const { error: err } = await supabase
      .from("goals")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (err) { setError(err.message); return; }
    setGoals((prev) =>
      status === "archived"
        ? prev.filter((g) => g.id !== id)
        : prev.map((g) => (g.id === id ? { ...g, status } : g))
    );
  }, []);

  const deleteGoal = useCallback(async (id: string) => {
    const { error: err } = await supabase.from("goals").delete().eq("id", id);
    if (err) { setError(err.message); return; }
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const saveReflection = useCallback(
    async (content: string, mood: Reflection["mood"]) => {
      const today = localTodayString();
      const now = new Date().toISOString();
      const { data, error: err } = await supabase
        .from("reflections")
        .upsert(
          { date: today, content: content.trim(), mood, updated_at: now },
          { onConflict: "date" }
        )
        .select()
        .single();
      if (err) { setError(err.message); return; }
      if (data) {
        const ref = data as Reflection;
        setTodayReflection(ref);
        setReflections((prev) => {
          const filtered = prev.filter((r) => r.date !== today);
          return [ref, ...filtered];
        });
      }
    },
    []
  );

  const saveCheckIn = useCallback(
    async (completedCount: number, totalCount: number, notes?: string) => {
      const today = localTodayString();
      const { data, error: err } = await supabase
        .from("check_ins")
        .upsert(
          {
            date: today,
            completed_count: completedCount,
            total_count: totalCount,
            notes: notes?.trim() || null,
          },
          { onConflict: "date" }
        )
        .select()
        .single();
      if (err) { setError(err.message); return; }
      if (data) setTodayCheckIn(data as CheckIn);
    },
    []
  );

  return (
    <JournalContext.Provider
      value={{
        goals,
        reflections,
        todayReflection,
        todayCheckIn,
        isLoading,
        error,
        addGoal,
        updateGoalStatus,
        deleteGoal,
        saveReflection,
        saveCheckIn,
        refresh: load,
      }}
    >
      {children}
    </JournalContext.Provider>
  );
}

export function useJournal(): JournalContextType {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error("useJournal must be used within JournalProvider");
  return ctx;
}
