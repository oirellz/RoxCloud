// Isi dengan Project URL dan Publishable/anon key dari Supabase Dashboard.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const SUPABASE_URL = 'https://vfrkuhujvgiemamqmryh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Z3tygcgNmPOgMaSinUABTA_HRuZDZVq';
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
export const isConfigured = !SUPABASE_URL.startsWith('YOUR_') && !SUPABASE_ANON_KEY.startsWith('YOUR_');
