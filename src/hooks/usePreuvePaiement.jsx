import { useEffect, useState } from 'react'
import { supabase } from '@/supabase/client'

const MARQUE = '/payment-proofs/'

/** Chemin du fichier dans le dossier payment-proofs, à partir de l'URL enregistrée */
export function cheminPreuve(url) {
  if (!url || !url.includes(MARQUE)) return null
  return decodeURIComponent(url.split(MARQUE)[1].split('?')[0])
}

/**
 * Lien temporaire (1 h) vers une preuve de paiement. Permet de rendre le
 * dossier privé : seul le client et le restaurant de la commande peuvent
 * l'ouvrir. En cas d'échec, on garde l'URL d'origine.
 */
export function usePreuvePaiement(url) {
  const [lien, setLien] = useState(null)
  useEffect(() => {
    let actif = true
    const chemin = cheminPreuve(url)
    if (!chemin) { setLien(url ?? null); return undefined }
    supabase.storage.from('payment-proofs').createSignedUrl(chemin, 3600).then(({ data }) => {
      if (actif) setLien(data?.signedUrl ?? url)
    }).catch(() => { if (actif) setLien(url) })
    return () => { actif = false }
  }, [url])
  return lien
}

/** Rend children(lien) avec le lien temporaire — utilisable dans une liste */
export function AvecPreuve({ url, children }) {
  const lien = usePreuvePaiement(url)
  return lien ? children(lien) : null
}
