import { supabase } from '@/supabase/client'

// ============================================================
// PROMOTIONS — CRUD restaurant + validation client
// ============================================================

/** Liste toutes les promotions d'un restaurant (actives ou non). */
export async function getPromotionsByRestaurant(restaurantId) {
  try {
    const { data, error } = await supabase
      .from('promotions')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return { data: data ?? [], error: null }
  } catch (err) {
    return { data: [], error: err.message }
  }
}

/** Crée une nouvelle promotion. */
export async function createPromotion(restaurantId, donnees) {
  try {
    const { data, error } = await supabase
      .from('promotions')
      .insert({ restaurant_id: restaurantId, ...donnees })
      .select()
      .single()
    if (error) throw error
    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/** Met à jour une promotion existante. */
export async function updatePromotion(id, donnees) {
  try {
    const { data, error } = await supabase
      .from('promotions')
      .update(donnees)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/** Supprime une promotion. */
export async function deletePromotion(id) {
  try {
    const { error } = await supabase
      .from('promotions')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { error: null }
  } catch (err) {
    return { error: err.message }
  }
}

/**
 * Valide un code promo pour un restaurant + montant donné.
 * Cherche d'abord dans les promos restaurant, puis dans les codes plateforme.
 * @param {string} code
 * @param {string} restaurantId
 * @param {number} sousTotal — montant avant remise (FCFA)
 */
export async function validatePromoCode(code, restaurantId, sousTotal) {
  try {
    // Vérification côté serveur : un seul code à la fois, rien n'est listé
    const { data: promo, error } = await supabase.rpc('verifier_code_promo', {
      p_code: code, p_restaurant_id: restaurantId,
    })
    if (error) throw error
    if (!promo) return { promo: null, remise: 0, error: 'Code invalide ou expiré' }

    if (promo.source === 'restaurant') {
      if (promo.epuise) return { promo: null, remise: 0, error: "Ce code a atteint sa limite d'utilisation" }
      const remise = promo.type === 'pourcentage'
        ? Math.round(sousTotal * promo.valeur / 100)
        : Math.min(promo.valeur, sousTotal)
      return { promo: { ...promo, _source: 'restaurant' }, remise, error: null }
    }

    if (promo.expire) return { promo: null, remise: 0, error: 'Code expiré' }
    if (promo.epuise) return { promo: null, remise: 0, error: "Ce code a atteint sa limite d'utilisation" }
    if (promo.min_commande > 0 && sousTotal < promo.min_commande) {
      return { promo: null, remise: 0, error: `Commande minimum : ${promo.min_commande} FCFA` }
    }
    const remise = promo.type === 'pourcentage'
      ? Math.round(sousTotal * promo.valeur / 100)
      : promo.type === 'livraison_gratuite'
        ? 0  // géré côté checkout sur fraisLivraison
        : Math.min(promo.valeur, sousTotal)
    return { promo: { ...promo, _source: 'platform' }, remise, error: null }
  } catch (err) {
    return { promo: null, remise: 0, error: err.message }
  }
}

/**
 * Incrémente le compteur d'utilisations d'un code plateforme.
 * Appelé après création réussie d'une commande.
 */
export async function incrementPlatformPromoUsage(code) {
  try {
    await supabase.rpc('utiliser_promo', { p_code: code })
  } catch (_) { /* best-effort */ }
}

/**
 * Incrémente le compteur d'utilisations d'une promotion.
 * Appelé après la création réussie d'une commande avec promo.
 * @param {string} promoId
 * @param {number} nbActuel — valeur actuelle de nb_utilisations
 */
export async function incrementPromoUsage(promoId) {
  try {
    const { error } = await supabase.rpc('utiliser_promotion_restaurant', { p_id: promoId })
    if (error) throw error
    return { error: null }
  } catch (err) {
    return { error: err.message }
  }
}
