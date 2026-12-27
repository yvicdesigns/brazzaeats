// Calculs simples du carnet de clients (fiche, groupes, fidélité) — sans accès réseau.

export const SEUIL_FIDELE        = 3   // commandes pour être « fidèle »
export const JOURS_NOUVEAU       = 30  // client arrivé il y a moins de 30 jours
export const JOURS_PERDU         = 30  // pas revenu depuis 30 jours
export const JOURS_ANNIVERSAIRE  = 7   // anniversaire dans les 7 prochains jours

export const GROUPES = {
  tous:         { label: 'Tous' },
  recompense:   { label: 'Récompense à donner' },
  fideles:      { label: 'Fidèles' },
  nouveaux:     { label: 'Nouveaux' },
  perdus:       { label: 'À relancer' },
  anniversaire: { label: 'Anniversaire' },
}

const JOUR = 86400000

/** Chiffres seulement, sans l'indicatif 242 (même règle que la base). */
export function normaliserTel(tel) {
  const chiffres = String(tel ?? '').replace(/\D/g, '').replace(/^(00)?242/, '')
  return chiffres || null
}

/** « 06 666 45 75 » pour l'affichage. */
export function formatTel(tel) {
  const t = normaliserTel(tel)
  if (!t) return ''
  if (t.length === 9) return `${t.slice(0, 2)} ${t.slice(2, 5)} ${t.slice(5, 7)} ${t.slice(7)}`
  return t
}

/** Lien WhatsApp vers le client, avec un message déjà écrit. */
export function lienWhatsApp(tel, message = '') {
  const t = normaliserTel(tel)
  if (!t) return null
  const q = message ? `?text=${encodeURIComponent(message)}` : ''
  return `https://wa.me/242${t}${q}`
}

/**
 * Ajoute à chaque fiche ses chiffres à partir des commandes qui comptent
 * (livrées, ou ventes comptoir rattachées à la fiche).
 * Une commande appartient à une fiche par fiche_client_id, sinon par client_id.
 */
export function statsParFiche(fiches, commandes) {
  const parId     = new Map(fiches.map(f => [f.id, f]))
  const parClient = new Map(fiches.filter(f => f.client_id).map(f => [f.client_id, f]))
  const stats     = new Map(fiches.map(f => [f.id, { nbCommandes: 0, totalDepense: 0, premiere: null, derniere: null }]))

  for (const c of commandes) {
    const fiche = (c.fiche_client_id && parId.get(c.fiche_client_id)) || (c.client_id && parClient.get(c.client_id))
    if (!fiche) continue
    const s = stats.get(fiche.id)
    s.nbCommandes  += 1
    s.totalDepense += c.montant_total ?? 0
    if (!s.premiere || c.created_at < s.premiere) s.premiere = c.created_at
    if (!s.derniere || c.created_at > s.derniere) s.derniere = c.created_at
  }

  return fiches.map(f => {
    const s = stats.get(f.id)
    return { ...f, ...s, panierMoyen: s.nbCommandes ? Math.round(s.totalDepense / s.nbCommandes) : 0 }
  })
}

/** Nombre de jours avant le prochain anniversaire (0 = aujourd'hui), ou null. */
export function joursAvantAnniversaire(anniversaire, maintenant = new Date()) {
  if (!anniversaire) return null
  const [, mois, jour] = String(anniversaire).slice(0, 10).split('-').map(Number)
  if (!mois || !jour) return null
  const aujourdhui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate())
  let prochain = new Date(aujourdhui.getFullYear(), mois - 1, jour)
  if (prochain < aujourdhui) prochain = new Date(aujourdhui.getFullYear() + 1, mois - 1, jour)
  return Math.round((prochain - aujourdhui) / JOUR)
}

/** Les groupes auxquels appartient un client (une fiche enrichie par statsParFiche). */
export function groupesDuClient(c, maintenant = new Date()) {
  const g = []
  const t = maintenant.getTime()
  if (c.recompenses_dispo > 0) g.push('recompense')
  if (c.nbCommandes >= SEUIL_FIDELE) g.push('fideles')
  const debut = c.premiere ?? c.created_at
  if (debut && t - new Date(debut).getTime() <= JOURS_NOUVEAU * JOUR) g.push('nouveaux')
  if (c.derniere && t - new Date(c.derniere).getTime() > JOURS_PERDU * JOUR) g.push('perdus')
  const j = joursAvantAnniversaire(c.anniversaire, maintenant)
  if (j !== null && j <= JOURS_ANNIVERSAIRE) g.push('anniversaire')
  return g
}

/** Les plats préférés d'un client : [{ nom, quantite }] du plus commandé au moins commandé. */
export function platsPreferes(commandes, max = 3) {
  const compte = new Map()
  for (const c of commandes) {
    for (const l of c.order_items ?? []) {
      const nom = l.menu_item?.nom ?? l.nom
      if (!nom) continue
      compte.set(nom, (compte.get(nom) ?? 0) + (l.quantite ?? 1))
    }
  }
  return [...compte.entries()]
    .map(([nom, quantite]) => ({ nom, quantite }))
    .sort((a, b) => b.quantite - a.quantite || a.nom.localeCompare(b.nom))
    .slice(0, max)
}

/** « Il y a 3 jours », « Aujourd'hui »… */
export function depuisQuand(iso, maintenant = new Date()) {
  if (!iso) return '—'
  const jours = Math.floor((maintenant.getTime() - new Date(iso).getTime()) / JOUR)
  if (jours <= 0) return "Aujourd'hui"
  if (jours === 1) return 'Hier'
  if (jours < 30) return `Il y a ${jours} jours`
  const mois = Math.floor(jours / 30)
  if (mois < 12) return `Il y a ${mois} mois`
  const ans = Math.floor(mois / 12)
  return `Il y a ${ans} an${ans > 1 ? 's' : ''}`
}

/** Phrase de la carte de fidélité : « Encore 7 commandes pour : 1 plat offert ». */
export function phraseCarte(tampons, requises, recompense) {
  const reste = Math.max(requises - tampons, 0)
  if (reste === 0) return `Récompense gagnée : ${recompense}`
  return `Encore ${reste} commande${reste > 1 ? 's' : ''} pour : ${recompense}`
}
