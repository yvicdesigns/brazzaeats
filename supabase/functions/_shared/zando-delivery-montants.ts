// Règle d'argent entre Zandofood et Zando Delivery (décision du porteur du projet, 1er décembre
// 2026) : la livraison est comprise dans ce que le client paie. Le livreur Zando n'encaisse donc
// JAMAIS plus que le total affiché au client par Zandofood.
//
// Commande payée par Mobile Money (même décision, précisée le même jour) : le client envoie le
// repas au restaurant et remet la course EN ESPÈCES au livreur Zando ; l'app le lui annonce avant
// la commande (orders.frais_livraison_au_livreur). Sans cette annonce (anciennes versions de
// l'app, où tout a été envoyé au restaurant), le livreur n'encaisse rien.
//
// Zando Delivery fait encaisser par son livreur « marchandise + course ». On lui déclare donc
// comme marchandise le total de la commande MOINS sa course : la somme des deux redonne
// exactement le total que le client a vu, quel que soit le montant des frais affiché par
// l'app (forfait des anciennes versions ou prix réel à la distance).
//
// Fichier sans dépendance : il est aussi testé par Vitest (src/utils/zandoDeliveryMontants.test.js).

export interface MontantsZandoDelivery {
  /** Marchandise à déclarer à Zando Delivery (champ cod.goodsAmountMinor), ou null : rien à encaisser. */
  marchandise: number | null
  /** Vrai : le livreur encaisse la course seule, en espèces (option collectFeeAtDelivery). */
  encaisserCourse: boolean
  /** Vrai : personne ne paie la course au livreur, Zandofood la doit à Zando Delivery (option billFeeToMerchant). */
  courseAChargeDeZandofood: boolean
  /** Ce que le livreur demandera au client à la porte, en FCFA. */
  aEncaisser: number
  /** Explication à montrer au restaurant quand le cas sort de l'ordinaire, sinon null. */
  note: string | null
}

export function montantsZandoDelivery(p: {
  /** orders.montant_total : valeur de la commande, livraison comprise (FCFA, entier). */
  montantTotal: number
  /** orders.solde_utilise : part déjà réglée avec le solde Zandofood du client, à ne pas réclamer. */
  soldeUtilise?: number | null
  /** Prix de la course donné par le devis Zando Delivery (FCFA, entier). */
  course: number
  /** Vrai si le client paie en espèces à la livraison ; faux s'il a déjà payé. */
  paiementEspeces: boolean
  /** orders.frais_livraison_au_livreur : course annoncée au client comme « à remettre au livreur ». */
  courseAnnonceeAuLivreur?: number | null
  /** Vrai si la livraison a été offerte au client (orders.frais_livraison = 0, code promo). */
  livraisonOfferte?: boolean
}): MontantsZandoDelivery {
  if (!p.paiementEspeces) {
    const annoncee = Math.max(0, Math.round(p.courseAnnonceeAuLivreur ?? 0))
    // Rien à remettre au livreur. Deux cas où personne ne le paie, et où Zandofood lui doit donc
    // la course (décisions du porteur du projet, 2 décembre 2026), mise à son compte chez Zando
    // Delivery : la livraison offerte, et le « 0 » écrit par l'app quand le reste à payer du
    // client (après solde ou remise) ne couvre pas la course. Un champ vide vient d'une ancienne
    // version de l'app (tout a été envoyé au restaurant) : rien ne change pour elle.
    if (annoncee === 0) {
      const zeroAnnonce = p.courseAnnonceeAuLivreur === 0
      return { marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: p.livraisonOfferte === true || zeroAnnonce, aEncaisser: 0, note: null }
    }
    const due = Math.max(0, Math.round(p.course))
    // Le livreur encaisse le prix du devis du moment. S'il diffère de ce qui a été annoncé au
    // client (grille de prix modifiée entre-temps), le restaurant est prévenu.
    return {
      marchandise: null,
      encaisserCourse: true,
      courseAChargeDeZandofood: false,
      aEncaisser: due,
      note: due === annoncee ? null : `Course Zando Delivery : ${due} F à remettre au livreur, alors que ${annoncee} F avaient été annoncés au client. Prévenez-le.`,
    }
  }
  // Ce que le client doit encore : la commande moins ce qu'il a déjà réglé avec son solde.
  const total = Math.max(0, Math.round(p.montantTotal) - Math.max(0, Math.round(p.soldeUtilise ?? 0)))
  const course = Math.max(0, Math.round(p.course))
  // Tout est déjà réglé (solde) : le livreur n'encaisse rien, Zandofood lui doit la course.
  if (total === 0) return { marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: Math.round(p.montantTotal) > 0, aEncaisser: 0, note: null }
  const marchandise = total - course
  if (marchandise >= 1) return { marchandise, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: total, note: null }
  // Total inférieur ou égal à la course (très petite commande) : Zando Delivery ne sait pas
  // encaisser moins que sa course. Plutôt que de faire payer trop au client, rien n'est encaissé
  // par le livreur, et le restaurant est prévenu.
  return {
    marchandise: null,
    encaisserCourse: false,
    courseAChargeDeZandofood: true,
    aEncaisser: 0,
    note: `Reste à payer (${total} F) inférieur ou égal à la course Zando Delivery (${course} F) : le livreur n'encaisse rien, à régler directement avec le client.`,
  }
}
