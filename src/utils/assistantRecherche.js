import { CONNAISSANCES } from '@/data/assistantConnaissances'

// Minuscules, sans accents, ponctuation → espaces
export function normaliser(texte = '') {
  return texte
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9+ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const MOTS_VIDES = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'a', 'au', 'aux',
  'je', 'j', 'tu', 'il', 'on', 'nous', 'vous', 'ma', 'mon', 'mes', 'ton', 'ta',
  'est', 'ce', 'c', 'ca', 'que', 'qui', 'quoi', 'pour', 'pas', 'ne', 'n', 'en', 'dans',
  'sur', 'avec', 'comment', 'faire', 'fait', 'peux', 'veux', 'bonjour', 'bonsoir',
  'salut', 'svp', 'merci', 'il y', 'y', 'l', 'd', 's', 'm', 't',
])

function racine(mot) {
  // Racine grossière : enlève les terminaisons courantes (pluriel, verbes)
  return mot.replace(/(ements|ement|ations|ation|ees|ee|es|er|ez|e|s|x)$/, '')
}

/** Vrai si l'entrée concerne ce rôle */
export function pourLeRole(entree, role) {
  return entree.pour.includes('tous') || entree.pour.includes(role)
}

/**
 * Cherche les meilleures réponses pour une question libre.
 * @returns {Array<{entree, score}>} trié du plus pertinent au moins pertinent
 */
export function chercher(question, role = 'client', max = 3) {
  const texte = normaliser(question)
  if (!texte) return []
  const mots = texte.split(' ').filter((m) => m.length > 1 && !MOTS_VIDES.has(m))
  const racines = mots.map(racine).filter((r) => r.length > 2)

  const resultats = CONNAISSANCES.map((entree) => {
    let score = 0
    for (const cle of entree.mots) {
      const c = normaliser(cle)
      if (c.includes(' ')) {
        if (texte.includes(c)) score += 4 // expression entière
      } else if (mots.includes(c)) {
        score += 3
      } else if (c.length > 3 && racines.some((r) => racine(c) === r)) {
        score += 2
      }
    }
    // Petit bonus si des mots de la question apparaissent dans le titre
    const titre = normaliser(entree.q)
    for (const r of racines) if (titre.includes(r)) score += 1
    // Priorité au bon rôle
    if (score > 0) {
      if (entree.pour.includes(role)) score += 1.5
      else if (!entree.pour.includes('tous')) score -= 3
    }
    return { entree, score }
  })

  return resultats
    .filter((r) => r.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
}

export function trouverParId(id) {
  return CONNAISSANCES.find((e) => e.id === id)
}
