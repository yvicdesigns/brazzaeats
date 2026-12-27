import { supabase } from '@/supabase/client'
import { normaliserTel } from '@/utils/clients'

const ok = (data) => ({ data, error: null })
const ko = (err) => ({ data: null, error: err?.message ?? String(err) })

// Commandes qui comptent pour un client : livrées, ou ventes comptoir rattachées à une fiche.
const COMMANDES_QUI_COMPTENT = 'statut.eq.livrée,fiche_client_id.not.is.null'

// ── Restaurant ───────────────────────────────────────────────

/** Carnet de clients + règle de fidélité, en un chargement. */
export async function getCarnet(restaurantId) {
  try {
    const [fiches, commandes, programme] = await Promise.all([
      supabase.from('fiches_clients').select('*').eq('restaurant_id', restaurantId),
      supabase.from('orders')
        .select('id, client_id, fiche_client_id, montant_total, created_at')
        .eq('restaurant_id', restaurantId)
        .neq('statut', 'annulée')
        .or(COMMANDES_QUI_COMPTENT)
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase.from('fidelite_programmes').select('*').eq('restaurant_id', restaurantId).maybeSingle(),
    ])
    for (const r of [fiches, commandes, programme]) if (r.error) throw r.error
    return ok({ fiches: fiches.data ?? [], commandes: commandes.data ?? [], programme: programme.data })
  } catch (err) { return ko(err) }
}

/** Tout le détail d'un client : ses commandes (avec les plats) et l'historique de sa carte. */
export async function getDetailFiche(fiche) {
  try {
    let q = supabase.from('orders')
      .select('id, created_at, statut, type, montant_total, client_id, fiche_client_id, order_items(quantite, menu_item:menu_items(nom))')
      .eq('restaurant_id', fiche.restaurant_id)
      .neq('statut', 'annulée')
      .order('created_at', { ascending: false })
      .limit(300)
    q = fiche.client_id
      ? q.or(`fiche_client_id.eq.${fiche.id},client_id.eq.${fiche.client_id}`)
      : q.eq('fiche_client_id', fiche.id)

    const [commandes, mouvements] = await Promise.all([
      q,
      supabase.from('fidelite_mouvements').select('*').eq('fiche_id', fiche.id)
        .order('created_at', { ascending: false }).limit(100),
    ])
    for (const r of [commandes, mouvements]) if (r.error) throw r.error
    // Même règle que le carnet : livrée, ou vente comptoir rattachée à la fiche
    const quiComptent = (commandes.data ?? []).filter(c => c.statut === 'livrée' || c.fiche_client_id === fiche.id)
    return ok({ commandes: quiComptent, mouvements: mouvements.data ?? [] })
  } catch (err) { return ko(err) }
}

export async function enregistrerProgramme(restaurantId, champs) {
  const { data, error } = await supabase.from('fidelite_programmes')
    .upsert({ restaurant_id: restaurantId, ...champs, updated_at: new Date().toISOString() })
    .select().single()
  return error ? ko(error) : ok(data)
}

/** Ajoute un client à la main. Avec un numéro, retrouve la fiche s'il est déjà inscrit. */
export async function creerFiche(restaurantId, { nom, telephone, anniversaire, notes }) {
  try {
    const tel = normaliserTel(telephone)
    let id
    if (tel) {
      const { data, error } = await supabase.rpc('fiche_par_telephone', {
        p_restaurant: restaurantId, p_telephone: tel, p_nom: nom ?? null,
      })
      if (error) throw error
      id = data
      const extra = {}
      if (anniversaire) extra.anniversaire = anniversaire
      if (notes?.trim()) extra.notes = notes
      if (Object.keys(extra).length) {
        const { error: e2 } = await supabase.from('fiches_clients').update(extra).eq('id', id)
        if (e2) throw e2
      }
    } else {
      const { data, error } = await supabase.from('fiches_clients')
        .insert({ restaurant_id: restaurantId, nom: nom ?? '', anniversaire: anniversaire || null, notes: notes || null })
        .select('id').single()
      if (error) throw error
      id = data.id
    }
    const { data: fiche, error } = await supabase.from('fiches_clients').select('*').eq('id', id).single()
    if (error) throw error
    return ok(fiche)
  } catch (err) { return ko(err) }
}

export async function modifierFiche(id, champs) {
  const propre = { ...champs }
  if ('telephone' in propre) propre.telephone = normaliserTel(propre.telephone)
  if ('anniversaire' in propre) propre.anniversaire = propre.anniversaire || null
  const { data, error } = await supabase.from('fiches_clients').update(propre).eq('id', id).select().single()
  if (error?.code === '23505') return ko('Ce numéro est déjà enregistré pour un autre client')
  return error ? ko(error) : ok(data)
}

export async function supprimerFiche(id) {
  const { error } = await supabase.from('fiches_clients').delete().eq('id', id)
  return error ? ko(error) : ok(true)
}

export async function donnerRecompense(ficheId) {
  const { data, error } = await supabase.rpc('donner_recompense', { p_fiche: ficheId })
  return error ? ko(error) : ok(data)
}

export async function corrigerTampons(ficheId, delta, note) {
  const { data, error } = await supabase.rpc('corriger_tampons', { p_fiche: ficheId, p_delta: delta, p_note: note ?? null })
  return error ? ko(error) : ok(data)
}

/** Vente comptoir : la fiche du client à partir de son numéro (créée si besoin). */
export async function ficheParTelephone(restaurantId, telephone, nom) {
  const { data, error } = await supabase.rpc('fiche_par_telephone', {
    p_restaurant: restaurantId, p_telephone: telephone, p_nom: nom || null,
  })
  return error ? ko(error) : ok(data)
}

/** Les clients de ce restaurant qui ont une récompense à recevoir (pour les signaler sur les commandes). */
export async function getRecompensesEnAttente(restaurantId) {
  const { data, error } = await supabase.from('fiches_clients')
    .select('id, client_id, nom, recompenses_dispo')
    .eq('restaurant_id', restaurantId).gt('recompenses_dispo', 0)
  return error ? ko(error) : ok(data ?? [])
}

// ── Client ───────────────────────────────────────────────────

/** La règle de fidélité affichée sur la page d'un restaurant (null si pas de carte). */
export async function getProgrammePublic(restaurantId) {
  const { data, error } = await supabase.from('fidelite_programmes')
    .select('commandes_requises, recompense, montant_min')
    .eq('restaurant_id', restaurantId).eq('actif', true).maybeSingle()
  return error ? ko(error) : ok(data)
}

/** Les cartes de fidélité du client connecté. */
export async function getMesCartes() {
  const { data, error } = await supabase.rpc('mes_cartes_fidelite')
  return error ? ko(error) : ok(data ?? [])
}
