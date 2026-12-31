// Bandeau pour activer les notifications sur le site (Web Push), sur cet appareil.
// Restaurant : toujours visible tant que ce n'est pas activé (rater une commande coûte cher).
// Client : on peut le fermer.
import { useState } from 'react'
import { BellRing, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '@/hooks/useAuth'
import { etatNotificationsWeb, activerNotificationsWeb } from '@/utils/notificationsWeb'

const TEXTES = {
  restaurant: 'Soyez prévenu de chaque nouvelle commande, même quand la page est fermée.',
  client: 'Soyez prévenu quand votre commande est acceptée et quand elle arrive.',
}

export default function BanniereNotifications({ pour = 'client', className = '' }) {
  const { user } = useAuth()
  const [etat, setEtat] = useState(() => etatNotificationsWeb())
  const [ferme, setFerme] = useState(() => pour === 'client' && sessionStorage.getItem('zf-notif-ferme') === '1')
  const [envoi, setEnvoi] = useState(false)

  if (!user?.id || ferme || !['a_activer', 'installer_ios', 'refuse'].includes(etat)) return null

  async function activer() {
    setEnvoi(true)
    try {
      const ok = await activerNotificationsWeb(user.id)
      if (ok) toast.success('Notifications activées sur cet appareil')
      else toast.error('Notifications non autorisées')
    } catch {
      toast.error("Impossible d'activer les notifications pour le moment")
    } finally {
      setEnvoi(false)
      setEtat(etatNotificationsWeb())
    }
  }

  function fermer() {
    sessionStorage.setItem('zf-notif-ferme', '1')
    setFerme(true)
  }

  return (
    <div className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 ${className}`}>
      <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
      <div className="min-w-0 flex-1 text-sm text-amber-900">
        {etat === 'a_activer' && (
          <>
            <p className="font-semibold">{TEXTES[pour]}</p>
            <button
              type="button"
              onClick={activer}
              disabled={envoi}
              className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-60"
            >
              {envoi ? 'Activation…' : 'Activer les notifications'}
            </button>
          </>
        )}
        {etat === 'installer_ios' && (
          <p>
            <span className="font-semibold">Pour recevoir les notifications sur iPhone ou iPad : </span>
            touchez <b>Partager</b>, puis <b>« Sur l'écran d'accueil »</b>, et ouvrez Zandofood depuis la nouvelle icône.
          </p>
        )}
        {etat === 'refuse' && (
          <p>
            <span className="font-semibold">Les notifications sont bloquées sur cet appareil. </span>
            Autorisez-les dans les réglages du navigateur (cadenas à côté de l'adresse) pour être prévenu.
          </p>
        )}
      </div>
      {pour === 'client' && (
        <button type="button" onClick={fermer} aria-label="Fermer" className="text-amber-700">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
