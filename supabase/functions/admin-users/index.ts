// Edge Function — opérations admin nécessitant la clé service_role.
// La clé service_role vit UNIQUEMENT ici (secret serveur), jamais dans le bundle client.
// Le caller doit être authentifié ET avoir role = 'admin' dans profiles.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// Numéro congolais toujours au format +242 suivi de 9 chiffres, quel que soit ce qui a été tapé
// (« 06 123 45 67 », « 061234567 », « +242 06… »). Fait ici, côté serveur, pour que la connexion
// marche même si le compte est créé depuis une ancienne version de l'app. null = numéro invalide.
function normaliserTelephone(telephone) {
  const chiffres = String(telephone ?? '').replace(/[^0-9]/g, '').replace(/^00(?=242)/, '')
  if (chiffres.length === 9) return `+242${chiffres}`
  if (chiffres.length === 12 && chiffres.startsWith('242')) return `+${chiffres}`
  return null
}

function phoneToFakeEmail(telephone) {
  const digits = telephone.replace(/[^0-9]/g, '')
  return `p${digits}@brazzaeats.local`
}

const NUMERO_INVALIDE = 'Numéro de téléphone invalide : il faut 9 chiffres, par exemple 06 123 45 67.'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabaseUrl  = Deno.env.get('SUPABASE_URL')
  const anonKey      = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  try {
    // ── Vérifier l'identité et le rôle du caller ──────────────
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Non authentifié' }, 401)

    const supabaseUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user }, error: userErr } = await supabaseUser.auth.getUser()
    if (userErr || !user) return json({ error: 'Session invalide' }, 401)

    const { data: profile, error: profileErr } = await supabaseUser
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileErr || profile?.role !== 'admin') {
      return json({ error: 'Accès refusé — réservé aux administrateurs' }, 403)
    }

    // ── Client service_role — bypass RLS, ne quitte jamais le serveur ──
    const supabaseAdmin = createClient(supabaseUrl, serviceKey)

    const { action, payload } = await req.json()

    switch (action) {

      // ── Créer un compte restaurant ──────────────────────────
      // En cas d'échec APRÈS la création du compte auth (ex. contrainte
      // manquante sur `restaurants`), on nettoie ce qu'on a déjà créé plutôt
      // que de laisser un compte fantôme sans restaurant associé — un tel
      // compte bloque ensuite toute nouvelle tentative avec le même
      // téléphone (email synthétique déjà pris), sans qu'aucun restaurant
      // ne soit visible dans la liste pour comprendre pourquoi.
      case 'createRestaurant': {
        const { nom, adresse, motDePasse, commissionRate = 0 } = payload
        const telephone = normaliserTelephone(payload.telephone)
        if (!telephone) return json({ error: NUMERO_INVALIDE }, 400)
        const email = phoneToFakeEmail(telephone)

        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email,
          password: motDePasse,
          email_confirm: true,
          user_metadata: { nom, telephone, role: 'restaurant' },
        })
        if (authError) throw authError

        const userId = authData.user?.id
        if (!userId) throw new Error('Impossible de créer le compte')

        try {
          const { error: profileError } = await supabaseAdmin
            .from('profiles')
            .upsert({ id: userId, nom, telephone, role: 'restaurant' }, { onConflict: 'id' })
          if (profileError) throw profileError

          const { data: resto, error: restoError } = await supabaseAdmin
            .from('restaurants')
            .insert({
              owner_id: userId,
              nom,
              adresse,
              statut: 'en_attente',
              commission_rate: commissionRate,
            })
            .select()
            .single()
          if (restoError) throw restoError

          return json({ data: resto })
        } catch (err) {
          await supabaseAdmin.from('profiles').delete().eq('id', userId)
          await supabaseAdmin.auth.admin.deleteUser(userId)
          throw err
        }
      }

      // ── Supprimer définitivement un restaurant + son compte auth ──
      // Suppression en cascade (commandes, menu, promos, versements, avis...)
      // via la fonction SQL supprimer_restaurant_definitivement, qui gère
      // aussi la suppression du profil et du compte auth du propriétaire.
      case 'deleteRestaurant': {
        const { restaurantId } = payload
        const { error } = await supabaseAdmin.rpc('supprimer_restaurant_definitivement', {
          p_restaurant_id: restaurantId,
        })
        if (error) throw error
        return json({ data: true })
      }

      // ── Créer un compte livreur ──────────────────────────────
      // Même précaution de rollback que createRestaurant ci-dessus.
      case 'createLivreur': {
        const { nom, motDePasse, vehicule = 'moto', zone = null } = payload
        const telephone = normaliserTelephone(payload.telephone)
        if (!telephone) return json({ error: NUMERO_INVALIDE }, 400)
        const email = phoneToFakeEmail(telephone)

        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email,
          password: motDePasse,
          email_confirm: true,
          user_metadata: { nom, telephone, role: 'livreur' },
        })
        if (authError) throw authError

        const userId = authData.user?.id
        if (!userId) throw new Error('Impossible de créer le compte')

        try {
          const { error: profileError } = await supabaseAdmin
            .from('profiles')
            .upsert({ id: userId, nom, telephone, role: 'livreur' }, { onConflict: 'id' })
          if (profileError) throw profileError

          const { data: livreur, error: livreurError } = await supabaseAdmin
            .from('livreurs')
            .insert({ id: userId, statut: 'en_attente', vehicule, zone })
            .select()
            .single()
          if (livreurError) throw livreurError

          return json({ data: { ...livreur, profile: { id: userId, nom, telephone } } })
        } catch (err) {
          await supabaseAdmin.from('profiles').delete().eq('id', userId)
          await supabaseAdmin.auth.admin.deleteUser(userId)
          throw err
        }
      }

      // ── Supprimer un livreur + son compte auth ──────────────
      case 'deleteLivreur': {
        const { id } = payload
        await supabaseAdmin.from('livreurs').delete().eq('id', id)
        await supabaseAdmin.from('profiles').delete().eq('id', id)
        const { error } = await supabaseAdmin.auth.admin.deleteUser(id)
        if (error) throw error
        return json({ data: true })
      }

      // ── Changer le mot de passe d'un utilisateur ────────────
      case 'changePassword': {
        const { userId, newPassword } = payload
        const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
          password: newPassword,
        })
        if (error) throw error
        return json({ data: true })
      }

      // ── Mettre à jour l'email auth d'un propriétaire ────────
      case 'updateOwnerEmail': {
        const { ownerId } = payload
        const telephone = normaliserTelephone(payload.telephone)
        if (!telephone) return json({ error: NUMERO_INVALIDE }, 400)
        const fakeEmail = phoneToFakeEmail(telephone)
        const { error } = await supabaseAdmin.auth.admin.updateUserById(ownerId, {
          email: fakeEmail,
        })
        if (error) throw error
        return json({ data: true })
      }

      default:
        return json({ error: `Action inconnue : ${action}` }, 400)
    }
  } catch (err) {
    return json({ error: err.message ?? String(err) }, 500)
  }
})
