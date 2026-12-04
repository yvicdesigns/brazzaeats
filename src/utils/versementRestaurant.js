// Ce que Zandofood doit encore à un restaurant pour ses commandes livrées.
//
// La règle elle-même est dans supabase/functions/_shared/versement-restaurant.ts (partagée
// avec la fonction qui demande le livreur) : l'argent des plats arrive directement au
// restaurant, par Mobile Money ou payé en espèces par le livreur à la collecte. Il ne reste
// donc ici que les cas rares où personne ne l'a remis (commandes d'avant ce fonctionnement).
import { duRestaurantPourCommande } from '../../supabase/functions/_shared/versement-restaurant.ts'

export { duRestaurantPourCommande }

/**
 * Regroupe les commandes par restaurant.
 * @returns {Record<string, {plats, commission, recuDirect, du, nbCommandes, ids, premierJour, dernierJour}>}
 */
export function versementsParRestaurant(commandes) {
  const parRestaurant = {}
  for (const c of commandes ?? []) {
    const m = duRestaurantPourCommande(c)
    const jour = String(c.created_at ?? '').slice(0, 10)
    const r = (parRestaurant[c.restaurant_id] ??= {
      plats: 0, commission: 0, recuDirect: 0, du: 0, nbCommandes: 0, ids: [],
      premierJour: jour, dernierJour: jour,
    })
    r.plats += m.plats
    r.commission += m.commission
    r.recuDirect += m.recuDirect
    r.du += m.du
    r.nbCommandes += 1
    r.ids.push(c.id)
    if (jour && (!r.premierJour || jour < r.premierJour)) r.premierJour = jour
    if (jour && (!r.dernierJour || jour > r.dernierJour)) r.dernierJour = jour
  }
  return parRestaurant
}
