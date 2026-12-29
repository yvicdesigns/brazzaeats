import { supabase } from '@/supabase/client'
import { avecDelaiMax } from '@/utils/avecDelaiMax'
import { brancherEnvoyeur } from '@/utils/caisseFile'

const ok = (data) => ({ data, error: null })
const ko = (err) => ({ data: null, error: err?.message ?? String(err) })

const CLE_MENU    = (id) => `zf-caisse-menu:${id}`
const CLE_SESSION = (id) => `zf-caisse-session:${id}`

function lireLocal(cle) {
  try { return JSON.parse(localStorage.getItem(cle) || 'null') } catch { return null }
}
function ecrireLocal(cle, valeur) {
  try {
    if (valeur === null) localStorage.removeItem(cle)
    else localStorage.setItem(cle, JSON.stringify(valeur))
  } catch { /* stockage plein */ }
}

// ── Envoi d'une vente (utilisé par la file hors ligne) ───────────
async function envoyerVente(vente) {
  const { data, error } = await avecDelaiMax(supabase.rpc('encaisser_vente', { p_vente: vente }), 15000)
  if (error) throw new Error(error.message)
  return data
}
brancherEnvoyeur(envoyerVente)

// ── Menu (gardé sur l'appareil : la caisse s'ouvre même sans réseau) ──
export function menuGarde(restaurantId) {
  return lireLocal(CLE_MENU(restaurantId))
}

export async function getMenuCaisse(restaurantId) {
  try {
    const { data, error } = await avecDelaiMax(supabase.from('menu_items')
      .select('id, nom, prix, variantes, disponible, image_url, stock_quantite, portions_possibles, categorie:menu_categories(id, nom, ordre)')
      .eq('restaurant_id', restaurantId)
      .order('nom'))
    if (error) throw error
    ecrireLocal(CLE_MENU(restaurantId), data)
    return ok(data)
  } catch (err) {
    const garde = menuGarde(restaurantId)
    return garde ? { data: garde, error: null, horsLigne: true } : ko(err)
  }
}

// ── Session ──────────────────────────────────────────────────
export function sessionGardee(restaurantId) {
  return lireLocal(CLE_SESSION(restaurantId))
}

/** La caisse ouverte du restaurant (null si fermée). Hors ligne : la dernière connue. */
export async function getSessionOuverte(restaurantId) {
  try {
    const { data, error } = await avecDelaiMax(supabase.from('caisse_sessions').select('*')
      .eq('restaurant_id', restaurantId).eq('statut', 'ouverte').maybeSingle())
    if (error) throw error
    ecrireLocal(CLE_SESSION(restaurantId), data)
    return ok(data)
  } catch (err) {
    const garde = sessionGardee(restaurantId)
    if (garde !== null) return { data: garde, error: null, horsLigne: true }
    return ko(err)
  }
}

export async function ouvrirCaisse(restaurantId, fond) {
  const { data, error } = await supabase.rpc('ouvrir_caisse', { p_restaurant: restaurantId, p_fond: fond })
  if (error) return ko(error)
  ecrireLocal(CLE_SESSION(restaurantId), data)
  return ok(data)
}

export async function getChiffres(sessionId) {
  const { data, error } = await supabase.rpc('chiffres_caisse', { p_session: sessionId })
  return error ? ko(error) : ok(data)
}

export async function fermerCaisse(restaurantId, sessionId, especesComptees, note) {
  const { data, error } = await supabase.rpc('fermer_caisse', {
    p_session: sessionId, p_especes_comptees: especesComptees, p_note: note || null,
  })
  if (error) return ko(error)
  ecrireLocal(CLE_SESSION(restaurantId), null)
  return ok(data)
}

export async function mouvementCaisse(sessionId, sens, montant, motif) {
  const { data, error } = await supabase.rpc('mouvement_caisse', {
    p_session: sessionId, p_sens: sens, p_montant: montant, p_motif: motif,
  })
  return error ? ko(error) : ok(data)
}

// ── Ventes ───────────────────────────────────────────────────
export async function getVentesSession(sessionId) {
  try {
    const [ventes, mouvements] = await avecDelaiMax(Promise.all([
      supabase.from('orders')
        .select('id, created_at, statut, montant_total, mode_paiement, notes, table_nom, sur_place, remise_caisse, especes_recues, motif_refus, order_items(quantite, prix_unitaire, variante, offert, menu_item:menu_items(nom))')
        .eq('caisse_session_id', sessionId)
        .order('created_at', { ascending: false }),
      supabase.from('caisse_mouvements').select('*').eq('session_id', sessionId).order('created_at', { ascending: false }),
    ]))
    for (const r of [ventes, mouvements]) if (r.error) throw r.error
    return ok({ ventes: ventes.data ?? [], mouvements: mouvements.data ?? [] })
  } catch (err) { return ko(err) }
}

export async function annulerVente(orderId, motif) {
  const { error } = await supabase.rpc('annuler_vente_caisse', { p_order: orderId, p_motif: motif })
  return error ? ko(error) : ok(true)
}

/** Client déjà connu, d'après son numéro (null si inconnu ou hors ligne). */
export async function chercherClient(restaurantId, telephoneNormalise) {
  try {
    const { data } = await avecDelaiMax(supabase.from('fiches_clients')
      .select('id, nom, tampons, recompenses_dispo')
      .eq('restaurant_id', restaurantId).eq('telephone', telephoneNormalise).maybeSingle(), 5000)
    return data ?? null
  } catch { return null }
}

export async function getDernieresSessions(restaurantId, nb = 10) {
  const { data, error } = await supabase.from('caisse_sessions').select('*')
    .eq('restaurant_id', restaurantId).order('ouverte_at', { ascending: false }).limit(nb)
  return error ? ko(error) : ok(data ?? [])
}
