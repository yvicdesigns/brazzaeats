import { useEffect, useState } from 'react'

// Suivi en direct d'une livraison confiée à Zando Delivery.
//
// Zando Delivery est la source de vérité de la livraison : son suivi public (le même que celui
// de sa propre page de suivi) donne l'étape réelle, la position du livreur, l'heure d'arrivée et
// le code de réception que le client doit donner à la porte. On le lit directement ici pour que
// le client n'ait pas à quitter Zandofood ni à recharger la page.
const API = import.meta.env.VITE_ZANDO_DELIVERY_API ?? 'https://api.zandodelivery.com'
const INTERVALLE_MS = 5000
const ETATS_FINAUX = ['DELIVERED', 'COMPLETED', 'CANCELLED', 'FAILED', 'RETURNED']

/** Jeton du lien de suivi (« https://suivi.zandodelivery.com/t/<jeton> »). */
export function jetonDeSuivi(url) {
  if (!url) return null
  const m = String(url).match(/\/t\/([A-Za-z0-9_-]+)/)
  return m ? m[1] : null
}

/**
 * Étape Zandofood correspondant à l'étape réelle de la livraison, ou null quand la livraison
 * n'a rien à dire (pas encore de livreur, ou livreur en chemin vers le restaurant : c'est alors
 * l'avancement de la cuisine qui compte).
 */
export function statutSelonLivraison(etat) {
  switch (etat) {
    case 'PICKED_UP':
    case 'IN_TRANSIT':
    case 'AT_DROPOFF':
    case 'DELIVERY_ISSUE':
      return 'en_livraison'
    case 'DELIVERED':
    case 'COMPLETED':
      return 'livrée'
    case 'CANCELLED':
    case 'FAILED':
    case 'RETURNED':
      return 'annulée'
    default:
      return null
  }
}

/** @returns {{ suivi: object|null, injoignable: boolean }} */
export function useSuiviZandoDelivery(urlDeSuivi) {
  const jeton = jetonDeSuivi(urlDeSuivi)
  const [suivi, setSuivi] = useState(null)
  const [injoignable, setInjoignable] = useState(false)

  useEffect(() => {
    if (!jeton) return undefined
    let actif = true
    let minuterie = null

    async function lire() {
      let fini = false
      try {
        const res = await fetch(`${API}/public/v1/tracking/${jeton}`)
        if (!res.ok) throw new Error(String(res.status))
        const vue = await res.json()
        if (!actif) return
        setSuivi(vue)
        setInjoignable(false)
        fini = ETATS_FINAUX.includes(vue.status)
      } catch {
        if (actif) setInjoignable(true)
      }
      if (actif && !fini) minuterie = setTimeout(lire, INTERVALLE_MS)
    }
    lire()

    return () => { actif = false; if (minuterie) clearTimeout(minuterie) }
  }, [jeton])

  return { suivi, injoignable }
}
