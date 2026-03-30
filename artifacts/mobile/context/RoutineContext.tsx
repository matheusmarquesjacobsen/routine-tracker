import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface Task {
  id: string;
  title: string;
  description?: string;
  timeOfDay: "morning" | "afternoon" | "evening" | "anytime";
  completed: boolean;
  order: number;
}

export interface DayRecord {
  date: string; // YYYY-MM-DD in local time
  completedCount: number;
  totalCount: number;
}

const TASKS_KEY = "@rotina/tasks";
const HISTORY_KEY = "@rotina/history";
const LAST_RESET_KEY = "@rotina/last_reset";

/** Returns today's date as a local-time YYYY-MM-DD string */
function localTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

const DEFAULT_TASKS: Task[] = [
  {
    id: generateId(),
    title: "Morning stretch",
    description: "5 minutes of light stretching",
    timeOfDay: "morning",
    completed: false,
    order: 0,
  },
  {
    id: generateId(),
    title: "Drink water",
    description: "Start the day hydrated",
    timeOfDay: "morning",
    completed: false,
    order: 1,
  },
  {
    id: generateId(),
    title: "Read",
    description: "15 minutes of reading",
    timeOfDay: "afternoon",
    completed: false,
    order: 2,
  },
  {
    id: generateId(),
    title: "Evening walk",
    description: "20 minute walk outside",
    timeOfDay: "evening",
    completed: false,
    order: 3,
  },
  {
    id: generateId(),
    title: "Gratitude journal",
    description: "Write 3 things you're grateful for",
    timeOfDay: "evening",
    completed: false,
    order: 4,
  },
];

interface RoutineContextType {
  tasks: Task[];
  history: DayRecord[];
  todayCompleted: number;
  todayTotal: number;
  streak: number;
  addTask: (task: Omit<Task, "id" | "completed" | "order">) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleTask: (id: string) => void;
  resetToday: () => void;
}

const RoutineContext = createContext<RoutineContextType | undefined>(undefined);

export function RoutineProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [tasksJson, historyJson, lastReset] = await Promise.all([
          AsyncStorage.getItem(TASKS_KEY),
          AsyncStorage.getItem(HISTORY_KEY),
          AsyncStorage.getItem(LAST_RESET_KEY),
        ]);

        let loadedTasks: Task[] = tasksJson
          ? (JSON.parse(tasksJson) as Task[])
          : DEFAULT_TASKS;
        const loadedHistory: DayRecord[] = historyJson
          ? (JSON.parse(historyJson) as DayRecord[])
          : [];

        const today = localTodayString();

        if (lastReset !== null && lastReset !== today) {
          // A real day transition from a known previous day — save yesterday's record
          const prevCompleted = loadedTasks.filter((t) => t.completed).length;
          const record: DayRecord = {
            date: lastReset,
            completedCount: prevCompleted,
            totalCount: loadedTasks.length,
          };
          const newHistory = [
            record,
            ...loadedHistory.filter((h) => h.date !== lastReset),
          ].slice(0, 90);
          await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
          setHistory(newHistory);
          // Reset tasks for the new day
          loadedTasks = loadedTasks.map((t) => ({ ...t, completed: false }));
          await AsyncStorage.setItem(LAST_RESET_KEY, today);
          await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(loadedTasks));
        } else if (lastReset === null) {
          // First ever run — just set the reset key, no history record yet
          await AsyncStorage.setItem(LAST_RESET_KEY, today);
          setHistory(loadedHistory);
          if (!tasksJson) {
            await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(loadedTasks));
          }
        } else {
          // Same day — no changes needed
          setHistory(loadedHistory);
        }

        setTasks(loadedTasks);
      } catch {
        setTasks(DEFAULT_TASKS);
      } finally {
        setLoaded(true);
      }
    }
    load();
  }, []);

  const saveTasks = useCallback(async (newTasks: Task[]) => {
    await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(newTasks));
  }, []);

  const addTask = useCallback(
    (task: Omit<Task, "id" | "completed" | "order">) => {
      setTasks((prev) => {
        const newTask: Task = {
          ...task,
          id: generateId(),
          completed: false,
          order: prev.length,
        };
        const next = [...prev, newTask];
        saveTasks(next);
        return next;
      });
    },
    [saveTasks]
  );

  const updateTask = useCallback(
    (id: string, updates: Partial<Task>) => {
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, ...updates } : t));
        saveTasks(next);
        return next;
      });
    },
    [saveTasks]
  );

  const deleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const next = prev.filter((t) => t.id !== id);
        saveTasks(next);
        return next;
      });
    },
    [saveTasks]
  );

  const toggleTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const next = prev.map((t) =>
          t.id === id ? { ...t, completed: !t.completed } : t
        );
        saveTasks(next);
        return next;
      });
    },
    [saveTasks]
  );

  const resetToday = useCallback(async () => {
    setTasks((prev) => {
      const next = prev.map((t) => ({ ...t, completed: false }));
      saveTasks(next);
      return next;
    });
    await AsyncStorage.setItem(LAST_RESET_KEY, localTodayString());
  }, [saveTasks]);

  const todayCompleted = tasks.filter((t) => t.completed).length;
  const todayTotal = tasks.length;

  const streak = React.useMemo(() => {
    if (history.length === 0) return 0;
    let count = 0;
    const sorted = [...history].sort((a, b) => b.date.localeCompare(a.date));
    for (const record of sorted) {
      if (record.completedCount === record.totalCount && record.totalCount > 0) {
        count++;
      } else {
        break;
      }
    }
    return count;
  }, [history]);

  if (!loaded) return null;

  return (
    <RoutineContext.Provider
      value={{
        tasks,
        history,
        todayCompleted,
        todayTotal,
        streak,
        addTask,
        updateTask,
        deleteTask,
        toggleTask,
        resetToday,
      }}
    >
      {children}
    </RoutineContext.Provider>
  );
}

export function useRoutine() {
  const ctx = useContext(RoutineContext);
  if (!ctx) throw new Error("useRoutine must be used within RoutineProvider");
  return ctx;
}
