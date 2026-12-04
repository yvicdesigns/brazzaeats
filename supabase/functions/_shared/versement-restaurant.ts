// Ce qui revient à un restaurant pour une commande, et qui le lui remet.
//
// Décision du porteur du projet (4 décembre 2026) : Zandofood ne garde JAMAIS l'argent des
// restaurants. Le prix des plats arrive directement au restaurant :
//   - par Mobile Money, envoyé par le client sur le numéro du restaurant ;
//   - sinon en espèces, payé par le livreur Zando Delivery au moment où il prend la commande
//     (il avance l'argent avec sa caisse de départ, puis encaisse le client à la porte).
// Les frais de livraison ne reviennent jamais au restaurant : ils vont au livreur.
//
//   dû au restaurant = prix des plats − commission − ce qu'il a déjà reçu directement
//
// Fichier sans dépendance : utilisé par la fonction zando-delivery-create (consigne au livreur)
// et par l'administration (src/utils/versementRestaurant.js), testé par Vitest.

export interface CommandePourVersement {
  type?: string | null
  mode_paiement?: string | null
  montant_total?: number | null
  frais_livraison?: number | null
  solde_utilise?: number | null
  frais_livraison_au_livreur?: number | null
  zando_delivery_ref?: string | null
  commission?: number | null
  /** Déjà payé en espèces au restaurant par le livreur Zando Delivery, à la collecte. */
  paye_par_livreur?: number | null
}

const entier = (n: number | null | undefined) => Math.max(0, Math.round(n ?? 0))

export function duRestaurantPourCommande(commande: CommandePourVersement) {
  const total = entier(commande.montant_total)
  const frais = entier(commande.frais_livraison)
  const solde = entier(commande.solde_utilise)
  const commission = entier(commande.commission)
  const plats = Math.max(0, total - frais)
  const payeParLeClient = Math.max(0, total - solde)

  let recuDuClient: number
  const parZandoDelivery = Boolean(commande.zando_delivery_ref)
  if (commande.type === 'livraison' && parZandoDelivery && commande.mode_paiement !== 'mobile_money') {
    // Espèces encaissées à la porte par le livreur Zando Delivery : le client ne paie rien au restaurant.
    recuDuClient = 0
  } else if (commande.mode_paiement === 'mobile_money' && typeof commande.frais_livraison_au_livreur === 'number') {
    // Mobile Money en deux parties : le restaurant a reçu tout sauf la course payée au livreur.
    recuDuClient = payeParLeClient - commande.frais_livraison_au_livreur
  } else {
    // Paiement direct au restaurant ; les frais de livraison éventuels vont à son livreur.
    recuDuClient = payeParLeClient - frais
  }
  recuDuClient = Math.min(plats, Math.max(0, Math.round(recuDuClient)))
  const recuDirect = recuDuClient + entier(commande.paye_par_livreur)

  return { plats, commission, recuDirect, du: plats - commission - recuDirect }
}

/**
 * Espèces que le livreur Zando Delivery doit remettre au restaurant en prenant la commande :
 * tout ce qui revient au restaurant et qu'il n'a pas reçu du client (0 s'il a déjà tout reçu).
 */
export function aPayerAuRestaurantParLeLivreur(commande: CommandePourVersement): number {
  const { du } = duRestaurantPourCommande({ ...commande, type: 'livraison', zando_delivery_ref: commande.zando_delivery_ref || 'zando-delivery', paye_par_livreur: 0 })
  return Math.max(0, du)
}
