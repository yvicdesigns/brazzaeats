// Edge Function — connexion avec un username.
// Le numéro de téléphone lié au username reste côté serveur : le client
// envoie username + mot de passe et reçoit directement la session.
// (Avant, le client lisait le téléphone dans profiles, ce qui obligeait à
// rendre tous les numéros lisibles sans connexion.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const ERREUR = 'Identifiant ou mot de passe incorrect'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405)

  let username = '', password = ''
  try {
    const body = await req.json()
    username = String(body?.username ?? '').trim()
    password = String(body?.password ?? '')
  } catch { /* corps invalide */ }
  if (!username || !password || username.length > 60) return json({ error: ERREUR }, 400)

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const publique = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } })

  // ilike sans jokers : on échappe % et _ pour une égalité insensible à la casse
  const motif = username.replace(/[\\%_]/g, (c) => '\\' + c)
  const { data: profil } = await admin.from('profiles').select('telephone').ilike('username', motif).maybeSingle()
  if (!profil?.telephone) return json({ error: ERREUR }, 401)

  const chiffres = String(profil.telephone).replace(/\D/g, '')
  const essais = [`p${chiffres}@brazzaeats.local`]
  // Anciens comptes créés sans l'indicatif 242
  const m = chiffres.match(/^242(\d{9})$/)
  if (m) essais.push(`p${m[1]}@brazzaeats.local`)

  for (const email of essais) {
    const { data, error } = await publique.auth.signInWithPassword({ email, password })
    if (!error && data.session) {
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
    }
  }
  return json({ error: ERREUR }, 401)
})
