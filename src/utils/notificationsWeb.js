// Notifications sur le site (Web Push) : la tablette ou le téléphone sonne même page fermée.
// Android (Chrome) : directement. iPhone / iPad : seulement si zandofood.com est ajouté à
// l'écran d'accueil (iOS 16.4 et plus). Dans les apps des stores, ce sont les notifications
// natives qui servent (usePushNotifications) : rien à faire ici.
import { Capacitor } from '@capacitor/core'
import { supabase } from '@/supabase/client'

// Clé publique VAPID (publique par nature ; la clé privée n'est que sur le serveur).
const CLE_PUBLIQUE_VAPID = 'BGxVPn-WguxgYFQoQf9olTlLO-6BOkkDFpG6IBHEMWMUd4kX-oqpXMxnUu5hVsWSH_gkFgGAB67WyW9QBCTX2xc'

function cleEnOctets(base64url) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export function estIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function estInstalleSurEcran() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

/**
 * État des notifications sur cet appareil :
 * 'natif' (app des stores) | 'actif' | 'a_activer' | 'refuse' | 'installer_ios' | 'impossible'
 */
export function etatNotificationsWeb() {
  if (Capacitor.isNativePlatform()) return 'natif'
  const pris = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!pris) return estIos() && !estInstalleSurEcran() ? 'installer_ios' : 'impossible'
  if (Notification.permission === 'denied') return 'refuse'
  if (Notification.permission === 'granted') return 'actif'
  return 'a_activer'
}

async function enregistrer(userId, abonnement) {
  const { error } = await supabase
    .from('push_tokens')
    .upsert({ user_id: userId, token: JSON.stringify(abonnement), platform: 'web' }, { onConflict: 'token' })
  if (error) throw error
}

/** À appeler sur un geste de l'utilisateur (bouton) : demande l'autorisation et abonne l'appareil. */
export async function activerNotificationsWeb(userId) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return false
  const sw = await navigator.serviceWorker.ready
  const abonnement = (await sw.pushManager.getSubscription())
    ?? await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(CLE_PUBLIQUE_VAPID) })
  await enregistrer(userId, abonnement)
  return true
}

/** Au chargement : si l'autorisation est déjà donnée, garde l'abonnement à jour (il peut changer). */
export async function rafraichirNotificationsWeb(userId) {
  if (etatNotificationsWeb() !== 'actif') return
  const sw = await navigator.serviceWorker.ready
  const abonnement = (await sw.pushManager.getSubscription())
    ?? await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(CLE_PUBLIQUE_VAPID) })
  await enregistrer(userId, abonnement)
}
