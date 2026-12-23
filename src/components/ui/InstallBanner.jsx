// Bannière d'installation.
// Android / ordinateur : beforeinstallprompt propose d'installer le site (PWA).
// iPhone / iPad : pas de beforeinstallprompt, on envoie vers l'app de l'App Store
// (c'est ce que voit un client qui arrive depuis Facebook ou Instagram).

import { useState, useEffect } from 'react'
import { X, Download } from 'lucide-react'
import { Capacitor } from '@capacitor/core'

const APP_STORE = 'https://apps.apple.com/app/zandofood/id6822618291'
const CLE_FERME = 'zf_banniere_app_fermee'

// Un iPhone ou un iPad qui regarde le site dans un navigateur (pas dans l'app,
// pas en raccourci d'écran d'accueil). L'iPad récent se présente comme un Mac tactile.
function estIosWeb() {
  if (Capacitor.isNativePlatform()) return false
  if (window.navigator.standalone) return false
  const ua = window.navigator.userAgent || ''
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1)
}

export default function InstallBanner() {
  const [prompt,  setPrompt]  = useState(null)  // événement beforeinstallprompt
  const [visible, setVisible] = useState(false)
  const [ios,     setIos]     = useState(false)

  useEffect(() => {
    // beforeinstallprompt se déclenche quand Chrome/Edge juge l'app installable
    function handleBeforeInstall(e) {
      e.preventDefault()        // empêche la mini-infobar automatique du navigateur
      setPrompt(e)              // sauvegarde l'événement pour le déclencher plus tard
      setVisible(true)
    }

    // appinstalled : masquer la bannière si l'utilisateur vient d'installer
    function handleInstalled() {
      setVisible(false)
      setPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled',        handleInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled',        handleInstalled)
    }
  }, [])

  // Masquer si déjà en mode standalone (PWA déjà installée)
  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setVisible(false)
    }
  }, [])

  // iPhone : proposer l'app, sauf si la bannière a déjà été fermée pendant cette visite
  useEffect(() => {
    if (!estIosWeb()) return
    try { if (sessionStorage.getItem(CLE_FERME)) return } catch { /* stockage refusé : on montre */ }
    setIos(true)
    setVisible(true)
  }, [])

  // ── Installer ────────────────────────────────────────────
  async function handleInstall() {
    if (!prompt) return
    prompt.prompt()
    const { outcome } = await prompt.userChoice
    // Peu importe le choix, on ferme la bannière
    setVisible(false)
    setPrompt(null)
    if (outcome === 'accepted') {
      // Optionnel : envoyer un événement analytics
    }
  }

  // ── Fermer pour la session ────────────────────────────────
  function handleDismiss() {
    setVisible(false)
    if (ios) { try { sessionStorage.setItem(CLE_FERME, '1') } catch { /* tant pis */ } }
    // Ne pas setPrompt(null) — permet de réessayer si l'utilisateur revient
  }

  if (!visible) return null

  return (
    <div
      className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50
                 w-[calc(100%-2rem)] max-w-sm pointer-events-none
                 bg-white border border-gray-200 rounded-2xl shadow-xl
                 flex items-center gap-3 px-4 py-3
                 animate-in fade-in slide-in-from-bottom-4 duration-300"
      role="banner"
      aria-label="Installer Zandofood"
    >
      {/* Icône */}
      <img src="/icons/icon-192x192.png" alt="" className="w-10 h-10 rounded-xl shrink-0" />

      {/* Texte */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-gray-900 leading-tight">
          {ios ? '📲 Zandofood sur iPhone' : '📲 Installer Zandofood'}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {ios ? "Commande plus vite avec l'application" : 'Accès rapide depuis votre téléphone'}
        </p>
      </div>

      {/* Bouton installer */}
      {ios ? (
        <a
          href={APP_STORE}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 flex items-center gap-1.5 bg-brand-500 text-white
                   text-xs font-bold px-3 py-2 rounded-xl hover:bg-brand-600
                   transition-colors min-h-[36px] pointer-events-auto"
      
        >
          <Download className="w-3.5 h-3.5" />
          Ouvrir
        </a>
      ) : (
        <button
          onClick={handleInstall}
          className="shrink-0 flex items-center gap-1.5 bg-brand-500 text-white
                   text-xs font-bold px-3 py-2 rounded-xl hover:bg-brand-600
                   transition-colors min-h-[36px] pointer-events-auto"
      
        >
          <Download className="w-3.5 h-3.5" />
          Installer
        </button>
      )}

      {/* Bouton fermer */}
      <button
        onClick={handleDismiss}
        className="shrink-0 p-1.5 rounded-xl hover:bg-gray-100 transition-colors
                   text-gray-400 hover:text-gray-600 pointer-events-auto"
        aria-label="Plus tard"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
