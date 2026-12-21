import { supabase } from '@/supabase/client'
import { JOURS_MESURE } from '@/utils/stock'

const ok  = (data) => ({ data, error: null })
const ko  = (err) => ({ data: null, error: err?.message ?? String(err) })

/** Tout ce que la page Stock affiche, en un seul chargement. */
export async function getStock(restaurantId) {
  try {
    const depuis = new Date(Date.now() - JOURS_MESURE * 86400000).toISOString()
    const [produits, recettes, plats, mouvements] = await Promise.all([
      supabase.from('stock_produits').select('*').eq('restaurant_id', restaurantId)
        .order('categorie').order('ordre').order('nom'),
      supabase.from('recettes').select('*').eq('restaurant_id', restaurantId),
      supabase.from('menu_items')
        .select('id, nom, prix, disponible, portions_possibles, categorie:menu_categories(nom, ordre)')
        .eq('restaurant_id', restaurantId).order('nom'),
      supabase.from('mouvements_stock').select('*').eq('restaurant_id', restaurantId)
        .gte('created_at', depuis).order('created_at', { ascending: false }).limit(1000),
    ])
    for (const r of [produits, recettes, plats, mouvements]) if (r.error) throw r.error
    return ok({ produits: produits.data, recettes: recettes.data, plats: plats.data, mouvements: mouvements.data })
  } catch (err) { return ko(err) }
}

export async function creerProduit(restaurantId, champs) {
  const { data, error } = await supabase.from('stock_produits')
    .insert({ restaurant_id: restaurantId, ...champs }).select().single()
  return error ? ko(error) : ok(data)
}

/** Modifie la fiche d'un produit (pas son stock : voir ajusterStock / inventaire). */
export async function modifierProduit(id, { nom, unite, categorie, seuil_alerte, cout_unitaire, actif }) {
  const { data, error } = await supabase.from('stock_produits')
    .update({ nom, unite, categorie, seuil_alerte, cout_unitaire, actif, updated_at: new Date().toISOString() })
    .eq('id', id).select().single()
  return error ? ko(error) : ok(data)
}

export async function supprimerProduit(id) {
  const { error } = await supabase.from('stock_produits').delete().eq('id', id)
  return error ? ko(error) : ok(true)
}

/** Achat (+), perte (−) ou ajustement. Renvoie le nouveau stock. */
export async function ajusterStock(produitId, quantite, type, note) {
  const { data, error } = await supabase.rpc('ajuster_stock', {
    p_produit: produitId, p_quantite: quantite, p_type: type, p_note: note ?? null,
  })
  return error ? ko(error) : ok(data)
}

/** Remplace la recette d'un plat : lignes = [{ produit_id, quantite }]. */
export async function enregistrerRecette(restaurantId, menuItemId, lignes) {
  try {
    const { error: e1 } = await supabase.from('recettes').delete().eq('menu_item_id', menuItemId)
    if (e1) throw e1
    if (lignes.length) {
      const { error: e2 } = await supabase.from('recettes').insert(
        lignes.map(l => ({ restaurant_id: restaurantId, menu_item_id: menuItemId, produit_id: l.produit_id, quantite: l.quantite }))
      )
      if (e2) throw e2
    }
    return ok(true)
  } catch (err) { return ko(err) }
}

/** lignes = [{ produit_id, compte, motif }] */
export async function enregistrerInventaire(restaurantId, lignes, note) {
  const { data, error } = await supabase.rpc('enregistrer_inventaire', {
    p_restaurant: restaurantId, p_lignes: lignes, p_note: note ?? null,
  })
  return error ? ko(error) : ok(data)
}

export async function getInventaires(restaurantId) {
  const { data, error } = await supabase.from('inventaires')
    .select('id, created_at, note, lignes:inventaire_lignes(nom, unite, stock_attendu, stock_compte, cout_unitaire, motif)')
    .eq('restaurant_id', restaurantId).order('created_at', { ascending: false }).limit(20)
  return error ? ko(error) : ok(data)
}
