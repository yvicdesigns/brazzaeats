// Ce que Zandofood doit déposer à un restaurant pour ses commandes livrées.
//
// Règle décidée par le porteur du projet (décembre 2026) :
//   dû au restaurant = prix des plats − commission − ce que le restaurant a déjà reçu directement
//
// - Les frais de livraison n'entrent jamais dans le versement : ils reviennent au livreur.
// - Commande livrée par Zando Delivery et payée en espèces : le livreur remet l'argent à
//   Zando Delivery, qui le reverse à Zandofood. Le restaurant n'a rien reçu : on lui doit les plats.
// - Commande payée par Mobile Money : le client a payé le restaurant directement. On ne lui doit
//   que la part réglée avec le solde Zandofood.
// - Retrait sur place, ou livraison par un livreur qui n'est pas de Zando Delivery : le client
//   (ou le livreur) paie le restaurant directement. Même chose : seule la part « solde » est due.

/** Montants d'une commande, en F CFA entiers. */
export function duRestaurantPourCommande(commande) {
  const total = Math.max(0, Math.round(commande.montant_total ?? 0))
  const frais = Math.max(0, Math.round(commande.frais_livraison ?? 0))
  const solde = Math.max(0, Math.round(commande.solde_utilise ?? 0))
  const commission = Math.max(0, Math.round(commande.commission ?? 0))
  const plats = Math.max(0, total - frais)
  const payeParLeClient = Math.max(0, total - solde)

  let recuDirect
  const parZandoDelivery = Boolean(commande.zando_delivery_ref)
  if (commande.type === 'livraison' && parZandoDelivery && commande.mode_paiement !== 'mobile_money') {
    // Espèces encaissées par le livreur Zando Delivery : rien n'arrive directement au restaurant.
    recuDirect = 0
  } else if (
    commande.mode_paiement === 'mobile_money' &&
    typeof commande.frais_livraison_au_livreur === 'number'
  ) {
    // Mobile Money en deux parties : le restaurant a reçu tout sauf la course payée au livreur.
    recuDirect = payeParLeClient - commande.frais_livraison_au_livreur
  } else {
    // Paiement direct au restaurant ; les frais de livraison éventuels vont à son livreur.
    recuDirect = payeParLeClient - frais
  }
  recuDirect = Math.min(plats, Math.max(0, Math.round(recuDirect)))

  return { plats, commission, recuDirect, du: plats - commission - recuDirect }
}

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
