import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// Client không dùng type generated, cho các bảng và RPC chưa có trong types.
export const db = supabase as unknown as SupabaseClient;
