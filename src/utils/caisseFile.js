// Ventes de caisse pas encore envoyées au serveur.
//
// Une vente encaissée est d'abord gardée ici (stockage de l'appareil, conservé même
// si la tablette ou le téléphone redémarre), puis envoyée. Si internet coupe, elle
// part dès que le réseau revient. Chaque vente porte son identifiant : la renvoyer
// plusieurs fois ne la crée qu'une fois (voir encaisser_vente côté serveur).
//
// Contrairement à la file du livreur, une vente refusée par le serveur n'est JAMAIS
// jetée en silence : elle reste affichée avec son erreur, le caissier décide.

const CLE = 'zf-caisse-file-v1'
const abonnes = new Set()
let envoyeur = null          // (vente) => Promise — branché par le service
let enCours = false

function lire() {
  try { return JSON.parse(localStorage.getItem(CLE) || '[]') } catch { return [] }
}
function ecrire(file) {
  try { localStorage.setItem(CLE, JSON.stringify(file)) } catch { /* stockage plein : la vente reste en mémoire */ }
  abonnes.forEach(fn => fn(file))
}

export function estErreurReseau(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const msg = (err?.message || String(err ?? '')).toLowerCase()
  return ['failed to fetch', 'network', 'load failed', 'délai dépassé', 'timeout', 'fetch'].some(m => msg.includes(m))
}

/** Les ventes en attente (toutes, ou d'un restaurant). */
export function ventesEnAttente(restaurantId = null) {
  const file = lire()
  return restaurantId ? file.filter(e => e.vente.restaurant_id === restaurantId) : file
}

export function surChangement(fn) {
  abonnes.add(fn)
  return () => abonnes.delete(fn)
}

export function brancherEnvoyeur(fn) {
  envoyeur = fn
}

/** Garde la vente puis tente l'envoi tout de suite. */
export function ajouterVente(vente) {
  const file = lire()
  if (!file.some(e => e.vente.id === vente.id)) {
    file.push({ vente, statut: 'attente', erreur: null, tentatives: 0 })
    ecrire(file)
  }
  return synchroniser()
}

/** Retire une vente de la file (après confirmation du caissier pour une vente en erreur). */
export function oublierVente(id) {
  ecrire(lire().filter(e => e.vente.id !== id))
}

/** Remet une vente en erreur dans la file d'envoi. */
export function reessayerVente(id) {
  ecrire(lire().map(e => (e.vente.id === id ? { ...e, statut: 'attente', erreur: null } : e)))
  return synchroniser()
}

/**
 * Envoie tout ce qui attend, dans l'ordre. S'arrête à la première coupure réseau
 * (inutile d'insister) ; une vente refusée passe en « erreur » et n'empêche pas les autres.
 * @returns {Promise<{envoyees:number, restantes:number}>}
 */
export async function synchroniser() {
  if (enCours || !envoyeur) return { envoyees: 0, restantes: lire().length }
  enCours = true
  let envoyees = 0
  try {
    for (const entree of lire()) {
      if (entree.statut !== 'attente') continue
      try {
        await envoyeur(entree.vente)
        ecrire(lire().filter(e => e.vente.id !== entree.vente.id))
        envoyees += 1
      } catch (err) {
        if (estErreurReseau(err)) {
          ecrire(lire().map(e => (e.vente.id === entree.vente.id ? { ...e, tentatives: e.tentatives + 1 } : e)))
          break
        }
        ecrire(lire().map(e => (e.vente.id === entree.vente.id
          ? { ...e, statut: 'erreur', erreur: err?.message ?? String(err), tentatives: e.tentatives + 1 }
          : e)))
      }
    }
  } finally {
    enCours = false
  }
  return { envoyees, restantes: lire().length }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { synchroniser() })
  setInterval(() => { if (lire().some(e => e.statut === 'attente')) synchroniser() }, 15000)
}
