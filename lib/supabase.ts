import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// null until the two variables are set, so the app keeps working without accounts.
export const supabase = url && key ? createClient(url, key) : null;
