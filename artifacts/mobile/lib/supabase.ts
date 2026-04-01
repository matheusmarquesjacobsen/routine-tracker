import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

export type Checkin = {
  id: string;
  data: string; // YYYY-MM-DD
  treinou: boolean | null;
  dormiu_7h: boolean | null;
  pre_treino_ok: boolean | null;
  cafe_ok: boolean | null;
  almoco_ok: boolean | null;
  lanche_ok: boolean | null;
  janta_ok: boolean | null;
  energia_trabalho: number | null;
  avancos_trabalho: string | null;
  leu_noticias: boolean | null;
  leu_livro: boolean | null;
  praticou_ingles: boolean | null;
  postou_linkedin: boolean | null;
  created_at: string;
};

export type Meta = {
  id: string;
  area: string;
  titulo: string;
  tipo_resposta: string;
  frequencia: string;
  valor_alvo: number | null;
  valor_atual: number | null;
  unidade: string | null;
};

export type Milestone = {
  id: string;
  meta_id: string;
  titulo: string;
  prazo: string | null;
  concluido: boolean;
};

export type Reflexao = {
  id: string;
  tipo: string;
  data: string;
  respostas: Record<string, unknown>;
  created_at: string;
};
