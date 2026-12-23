// ------------------------------------------------------------
// Cache mémoire très simple (module-level, perdu au rechargement complet
// de l'app) — pensé pour le pattern "stale-while-revalidate" : on affiche
// immédiatement la dernière donnée connue pendant qu'on revalide en fond,
// plutôt que de ré-afficher un écran de chargement à chaque navigation
// vers un onglet déjà visité.
// ------------------------------------------------------------
const _cache = new Map()

export function lireCache(cle) {
  return _cache.get(cle)?.data
}

export function ecrireCache(cle, data) {
  _cache.set(cle, { data, horodatage: Date.now() })
}

// ------------------------------------------------------------
// Variante gardée sur le téléphone (localStorage) : survit à la fermeture de
// l'app. À l'ouverture, on affiche tout de suite la dernière liste connue au
// lieu d'un écran vide, le temps que le réseau (souvent lent) réponde.
// ------------------------------------------------------------
const PREFIXE = 'zf-cache:'
const DUREE_MAX_MS = 7 * 24 * 3600 * 1000 // au-delà, trop ancien pour être montré

export function lireCacheDurable(cle) {
  try {
    const brut = localStorage.getItem(PREFIXE + cle)
    if (!brut) return undefined
    const { data, horodatage } = JSON.parse(brut)
    if (Date.now() - horodatage > DUREE_MAX_MS) return undefined
    return data
  } catch {
    return undefined
  }
}

export function ecrireCacheDurable(cle, data) {
  try {
    localStorage.setItem(PREFIXE + cle, JSON.stringify({ data, horodatage: Date.now() }))
  } catch {
    // Stockage plein ou indisponible : sans gravité, on rechargera depuis le réseau
  }
}

/**
 * @returns {boolean} true si rien en cache, ou si plus vieux que maxAgeMs
 */
export function estPerime(cle, maxAgeMs) {
  const entree = _cache.get(cle)
  if (!entree) return true
  return Date.now() - entree.horodatage > maxAgeMs
}
