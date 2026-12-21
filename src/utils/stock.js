// Calculs du stock : portions encore possibles, produits en alerte, liste de courses.
// Les quantités d'une recette sont toujours dans l'unité du produit (kg, l, pièce…).

export const UNITES = [
  { id: 'kg',    label: 'kg',    long: 'kilogramme' },
  { id: 'g',     label: 'g',     long: 'gramme' },
  { id: 'l',     label: 'L',     long: 'litre' },
  { id: 'ml',    label: 'ml',    long: 'millilitre' },
  { id: 'piece', label: 'pièce', long: 'pièce' },
]

export const CATEGORIES_PRODUIT = [
  { id: 'ingredient', label: 'Ingrédients' },
  { id: 'boisson',    label: 'Boissons' },
  { id: 'emballage',  label: 'Emballages' },
]

/** En dessous de ce nombre de portions, le plat est signalé « bientôt fini ». */
export const SEUIL_BIENTOT_FINI = 5
/** En dessous de ce nombre de jours de réserve, le produit entre dans la liste des courses. */
export const JOURS_ALERTE = 3
/** La liste des courses vise cette réserve, en jours. */
export const JOURS_VISES = 7
/** Période sur laquelle on mesure la consommation moyenne. */
export const JOURS_MESURE = 14

export const libelleUnite = (u) => UNITES.find(x => x.id === u)?.label ?? u

/** Affiche une quantité sans décimales inutiles : 2 → « 2 », 0,125 → « 0,125 ». */
export function formatQuantite(q, unite) {
  const n = Number(q) || 0
  const texte = n.toLocaleString('fr-FR', { maximumFractionDigits: 3 })
  return unite ? `${texte} ${libelleUnite(unite)}` : texte
}

/**
 * Pour un plat : combien de fois il peut encore être préparé, et quel produit
 * manquera en premier. Renvoie { possibles: null } si le plat n'a pas de recette.
 */
export function portionsDuPlat(lignesRecette, produitsParId) {
  if (!lignesRecette?.length) return { possibles: null, limitePar: null }
  let possibles = Infinity
  let limitePar = null
  for (const l of lignesRecette) {
    const p = produitsParId[l.produit_id]
    if (!p || !p.actif) continue
    const n = Math.floor(Number(p.stock_actuel) / Number(l.quantite) + 1e-9)
    if (n < possibles) { possibles = n; limitePar = p }
  }
  if (possibles === Infinity) return { possibles: null, limitePar: null }
  return { possibles: Math.max(0, possibles), limitePar }
}

export function enAlerte(p) {
  return p.actif && Number(p.seuil_alerte) > 0 && Number(p.stock_actuel) <= Number(p.seuil_alerte)
}

/**
 * Consommation moyenne par jour de chaque produit, d'après les ventes des
 * JOURS_MESURE derniers jours (mouvements de type « vente », négatifs).
 */
export function consommationParJour(mouvements, maintenant = new Date()) {
  const depuis = maintenant.getTime() - JOURS_MESURE * 86400000
  const total = {}
  for (const m of mouvements ?? []) {
    if (m.type !== 'vente' && m.type !== 'annulation') continue
    if (new Date(m.created_at).getTime() < depuis) continue
    total[m.produit_id] = (total[m.produit_id] ?? 0) - Number(m.quantite)
  }
  const parJour = {}
  for (const [id, q] of Object.entries(total)) parJour[id] = Math.max(0, q) / JOURS_MESURE
  return parJour
}

/**
 * Liste des courses : produits sous leur seuil d'alerte, ou qui n'ont plus que
 * JOURS_ALERTE jours de réserve au rythme actuel. Quantité proposée : de quoi
 * tenir JOURS_VISES jours (ou remonter au double du seuil si on n'a pas de rythme).
 */
export function listeDesCourses(produits, mouvements, maintenant = new Date()) {
  const rythme = consommationParJour(mouvements, maintenant)
  const liste = []
  for (const p of produits ?? []) {
    if (!p.actif) continue
    const stock = Number(p.stock_actuel)
    const parJour = rythme[p.id] ?? 0
    const joursRestants = parJour > 0 ? stock / parJour : null
    const sousSeuil = enAlerte(p)
    const bientotVide = joursRestants !== null && joursRestants < JOURS_ALERTE
    if (!sousSeuil && !bientotVide) continue
    const cible = parJour > 0 ? parJour * JOURS_VISES : Number(p.seuil_alerte) * 2
    const aAcheter = Math.max(0, cible - stock)
    liste.push({ produit: p, parJour, joursRestants, aAcheter, sousSeuil })
  }
  return liste.sort((a, b) => (a.joursRestants ?? 0) - (b.joursRestants ?? 0))
}

/** Valeur du stock (en FCFA) : stock × coût unitaire. */
export function valeurDuStock(produits) {
  return (produits ?? []).reduce((s, p) => s + (p.actif ? Number(p.stock_actuel) * Number(p.cout_unitaire || 0) : 0), 0)
}
