// Calculs de la caisse — sans réseau, testés. Le serveur refait le calcul des prix
// (encaisser_vente) : ici, c'est ce que voit le caissier pendant qu'il compose le ticket.

/** Clé d'une ligne : le même plat dans deux tailles fait deux lignes. */
export const cleLigne = (menuItemId, variante, offert = false) => `${menuItemId}|${variante ?? ''}|${offert ? 1 : 0}`

/** Prix d'un article pour une taille donnée (ou son prix de base). */
export function prixArticle(item, variante = null) {
  if (variante && Array.isArray(item?.variantes)) {
    const v = item.variantes.find(x => x.nom === variante)
    if (v) return Number(v.prix) || 0
  }
  return Number(item?.prix) || 0
}

/** Ajoute un article au ticket (ou augmente sa quantité). Renvoie un nouveau tableau. */
export function ajouterAuTicket(lignes, item, variante = null) {
  const cle = cleLigne(item.id, variante)
  const existe = lignes.find(l => l.cle === cle)
  if (existe) return lignes.map(l => (l.cle === cle ? { ...l, quantite: l.quantite + 1 } : l))
  return [...lignes, {
    cle, menu_item_id: item.id, nom: item.nom, variante, offert: false,
    prix: prixArticle(item, variante), quantite: 1,
  }]
}

/** Change la quantité d'une ligne ; à 0 la ligne disparaît. */
export function changerQuantite(lignes, cle, delta) {
  return lignes
    .map(l => (l.cle === cle ? { ...l, quantite: l.quantite + delta } : l))
    .filter(l => l.quantite > 0)
}

/** Offre une unité d'une ligne (elle passe sur une ligne « offert » à 0 FCFA). */
export function offrirUn(lignes, cle) {
  const l = lignes.find(x => x.cle === cle)
  if (!l || l.offert) return lignes
  const cleOfferte = cleLigne(l.menu_item_id, l.variante, true)
  let res = changerQuantite(lignes, cle, -1)
  const dejaOfferte = res.find(x => x.cle === cleOfferte)
  res = dejaOfferte
    ? res.map(x => (x.cle === cleOfferte ? { ...x, quantite: x.quantite + 1 } : x))
    : [...res, { ...l, cle: cleOfferte, offert: true, quantite: 1 }]
  return res
}

export const prixLigne = (l) => (l.offert ? 0 : l.prix * l.quantite)

/** Sous-total, remise (montant ou pourcentage, jamais plus que le sous-total) et total. */
export function totauxTicket(lignes, remise = null) {
  const sousTotal = lignes.reduce((s, l) => s + prixLigne(l), 0)
  const valeurOfferte = lignes.filter(l => l.offert).reduce((s, l) => s + l.prix * l.quantite, 0)
  let montantRemise = 0
  if (remise?.valeur > 0) {
    montantRemise = remise.type === 'pourcent'
      ? Math.round(sousTotal * Math.min(remise.valeur, 100) / 100)
      : Math.round(remise.valeur)
  }
  montantRemise = Math.min(Math.max(montantRemise, 0), sousTotal)
  const nbArticles = lignes.reduce((s, l) => s + l.quantite, 0)
  return { sousTotal, montantRemise, total: sousTotal - montantRemise, valeurOfferte, nbArticles }
}

/** Monnaie à rendre (null si le client n'a pas donné assez). */
export function monnaieARendre(total, recu) {
  const r = Number(recu) || 0
  if (r < total) return null
  return r - total
}

/**
 * Montants proposés en un toucher pour les espèces reçues : le compte juste,
 * puis les arrondis aux billets courants (500, 1 000, 5 000, 10 000).
 */
export function montantsRapides(total) {
  if (!(total > 0)) return []
  const res = new Set([total])
  for (const pas of [500, 1000, 5000, 10000]) {
    const arrondi = Math.ceil(total / pas) * pas
    if (arrondi > total) res.add(arrondi)
  }
  return [...res].sort((a, b) => a - b).slice(0, 4)
}

/** Espèces qui doivent être dans le tiroir. */
export function especesAttendues({ fondDepart = 0, totalEspeces = 0, entrees = 0, sorties = 0 }) {
  return fondDepart + totalEspeces + entrees - sorties
}

/** Chiffres d'une session à partir des ventes (y compris celles pas encore envoyées). */
export function chiffresVentes(ventes) {
  const ok = ventes.filter(v => v.statut !== 'annulée')
  const somme = (liste) => liste.reduce((s, v) => s + (v.montant_total ?? 0), 0)
  return {
    nbVentes: ok.length,
    nbAnnulees: ventes.length - ok.length,
    totalVentes: somme(ok),
    totalEspeces: somme(ok.filter(v => v.mode_paiement === 'cash')),
    totalMobileMoney: somme(ok.filter(v => v.mode_paiement === 'mobile_money')),
  }
}

/** Identifiant unique créé sur l'appareil (la vente garde le même même si elle est renvoyée). */
export function nouvelId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  // Repli pour les vieux navigateurs
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

/** Numéro court affiché sur le ticket : les 6 premiers caractères de l'identifiant. */
export const numeroTicket = (id) => String(id ?? '').slice(0, 6).toUpperCase()
