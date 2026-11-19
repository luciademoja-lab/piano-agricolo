// Edge Function: l'iscrizione dei clienti dal sito (#/registrati). Chiunque può chiamarla.
// Crea un utente di Auth già confermato (non parte nessuna email): il profilo "cliente" e i
// consensi li scrive il trigger handle_new_user. La logica sta in ../_shared/signup.ts ed è testata.
//
// Deploy: npx supabase --workdir backend functions deploy signup
// Non servono segreti: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY li fornisce Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleSignup } from '../_shared/signup.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

  const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  let input: Record<string, unknown> = {};
  try { input = await req.json(); } catch { /* handled by the checks */ }

  const result = await handleSignup(input, {
    recentSignups: async () => {
      const { data, error } = await service.rpc('_recent_signups');
      if (error) throw new Error(error.message);
      return Number(data) || 0;
    },
    createUser: async (u) => {
      const { data, error } = await service.auth.admin.createUser({ ...u, email_confirm: true });
      if (error || !data.user) throw new Error(error?.message ?? 'no user returned');
      return { id: data.user.id };
    },
  });

  return new Response(JSON.stringify(result.body), { status: result.status, headers: { ...cors, 'Content-Type': 'application/json' } });
});
