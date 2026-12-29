import { useState } from 'react'
import { LocateFixed, Loader2, ExternalLink } from 'lucide-react'
import toast from 'react-hot-toast'
import { Geolocation } from '@capacitor/geolocation'
import { Capacitor } from '@capacitor/core'

// Au-delà, la position vient sans doute du réseau (pas du GPS) : on prévient.
const PRECISION_MAX_CONSEILLEE = 100 // mètres

async function lirePosition(hautePrecision) {
  const { coords } = await Geolocation.getCurrentPosition({
    enableHighAccuracy: hautePrecision,
    timeout: 15000,
    maximumAge: 0, // toujours une lecture fraîche, jamais une position en cache
  })
  return {
    latitude:  Number(coords.latitude.toFixed(6)),
    longitude: Number(coords.longitude.toFixed(6)),
    precision: Math.round(coords.accuracy ?? 0),
  }
}

/**
 * Bouton « Détecter la position » : lit la position GPS de l'appareil et la
 * renvoie via onPosition({ latitude, longitude, precision }).
 * À utiliser debout devant (ou dans) le restaurant.
 */
export default function BoutonPositionGps({ onPosition, latitude, longitude, libelle = 'Détecter la position du restaurant' }) {
  const [chargement, setChargement] = useState(false)
  const [precision, setPrecision] = useState(null)

  async function detecter() {
    setChargement(true)
    try {
      // requestPermissions n'existe que dans l'app mobile ; sur le web, le
      // navigateur demande l'autorisation lui-même.
      if (Capacitor.isNativePlatform()) {
        const permission = await Geolocation.requestPermissions()
        if (permission.location === 'denied') {
          toast.error('Localisation refusée. Activez-la dans les réglages de l’appareil.')
          return
        }
      }
      let pos
      try {
        pos = await lirePosition(true)
      } catch (err) {
        // Un ordinateur sans GPS échoue souvent en haute précision : on réessaie sans.
        if (err?.code === 1 || /denied|refus/i.test(err?.message ?? '')) throw err
        pos = await lirePosition(false)
      }
      setPrecision(pos.precision)
      onPosition(pos)
      if (pos.precision > PRECISION_MAX_CONSEILLEE) {
        toast(`Position trouvée, mais peu précise (± ${pos.precision} m). Sortez devant le restaurant et réessayez.`, { icon: '⚠️', duration: 6000 })
      } else {
        toast.success(`Position trouvée (± ${pos.precision} m)`)
      }
    } catch (err) {
      const refus = err?.code === 1 || /denied|refus/i.test(err?.message ?? '')
      toast.error(refus
        ? 'Localisation refusée. Autorisez la position pour ce site dans le navigateur, puis réessayez.'
        : 'Impossible de trouver la position. Activez la localisation de l’appareil et réessayez, de préférence dehors.')
    } finally {
      setChargement(false)
    }
  }

  const aDesCoordonnees = latitude !== '' && latitude != null && longitude !== '' && longitude != null

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={detecter}
        disabled={chargement}
        className="w-full flex items-center justify-center gap-2 rounded-xl border border-brand-500 text-brand-600
                   bg-white py-2.5 text-sm font-bold hover:bg-brand-50 disabled:opacity-50"
      >
        {chargement ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
        {chargement ? 'Recherche de la position…' : libelle}
      </button>
      {aDesCoordonnees && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-gray-500">
          <span>
            {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}
            {precision != null && ` · ± ${precision} m`}
          </span>
          <a
            href={`https://www.google.com/maps?q=${latitude},${longitude}`}
            target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-brand-600"
          >
            Vérifier sur la carte <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
      <p className="text-[11px] text-gray-400">À faire devant le restaurant, avec la localisation activée.</p>
    </div>
  )
}
