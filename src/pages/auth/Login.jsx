import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, AtSign, Phone } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth, useAuthStore } from '@/hooks/useAuth'
import { REDIRECT_PAR_ROLE } from '@/utils/constants'

// ══════════════════════════════════════════════════════════
// Page Login
// ══════════════════════════════════════════════════════════
export default function Login() {
  const navigate = useNavigate()
  const { login, logout, user, profile, role, loading: authLoading } = useAuth()

  // Par défaut, connexion par téléphone (préfixe +242 fixe) — la grande majorité
  // des comptes s'identifient ainsi. "autreIdentifiant" bascule vers un champ
  // libre pour ceux qui préfèrent utiliser leur username ou un email.
  const [autreIdentifiant, setAutreIdentifiant] = useState(false)
  const [telephoneLocal,   setTelephoneLocal]   = useState('')
  const [identifier,       setIdentifier]       = useState('')
  const [password,         setPassword]         = useState('')
  const [mdpVisible,       setMdpVisible]       = useState(false)
  const [submitting,       setSubmitting]       = useState(false)

  const identifiantFinal = autreIdentifiant ? identifier.trim() : `+242${telephoneLocal}`
  const identifiantValide = autreIdentifiant ? identifier.trim().length > 0 : telephoneLocal.length === 9

  // Rediriger si déjà connecté
  useEffect(() => {
    if (authLoading || !user) return
    if (profile) {
      navigate(REDIRECT_PAR_ROLE[role ?? 'client'] ?? '/', { replace: true })
    } else {
      // Session sans fiche profil (ex. inscription interrompue) : on la ferme
      // pour que la personne puisse se connecter, au lieu de la renvoyer en
      // boucle vers l'accueil.
      logout()
    }
  }, [user, profile, role, authLoading, navigate, logout])

  // ── Connexion ──────────────────────────────────────────
  async function handleSubmit(e) {
    e.preventDefault()
    if (!identifiantValide || !password) return

    setSubmitting(true)
    try {
      // Timeout 15s pour éviter un spinner infini si Supabase ne répond pas
      const loginPromise = login(identifiantFinal, password)
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Délai dépassé, réessayez')), 15000)
      )
      const { error } = await Promise.race([loginPromise, timeoutPromise])

      if (error) {
        const msg = error.message?.includes('Invalid login credentials')
          ? 'Identifiant ou mot de passe incorrect'
          : error.message?.includes('Email not confirmed')
            ? 'Compte non confirmé — vérifiez vos emails'
            : error.message ?? 'Erreur de connexion'
        toast.error(msg)
        return
      }

      // Attendre que le profil soit chargé (max 2s)
      let role = useAuthStore.getState().role
      for (let i = 0; i < 4 && !role; i++) {
        await new Promise(r => setTimeout(r, 500))
        role = useAuthStore.getState().role
      }
      navigate(REDIRECT_PAR_ROLE[role ?? 'client'] ?? '/', { replace: true })
    } catch (err) {
      toast.error(err.message ?? 'Erreur de connexion')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col overflow-y-auto">
      <div className="flex-1 flex flex-col items-center justify-start px-6 pt-10 pb-8">

        {/* Logo — le logo Zando est lui-même le nom stylisé, il domine ; le texte
            qui l'accompagne reste petit, juste là pour la lisibilité. */}
        <div className="mb-6 text-center">
          <img src="/logo-zando.svg" alt="Zandofood" className="w-60 max-w-[68vw] mx-auto" />
          <p className="text-sm text-gray-500 mt-2">Commandez à Brazzaville</p>
        </div>

        <div className="w-full max-w-sm">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <h2 className="text-xl font-bold text-gray-800">Content de vous revoir</h2>
            <p className="text-sm text-gray-500 -mt-2 mb-2">Connectez-vous pour accéder à votre compte.</p>

            {/* Identifiant */}
            {!autreIdentifiant ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Numéro de téléphone
                </label>
                <div className="flex items-center rounded-xl border border-gray-300 overflow-hidden
                                 focus-within:ring-2 focus-within:ring-brand-400">
                  <span className="flex items-center gap-1.5 px-3 py-3 text-sm text-gray-500
                                    bg-gray-50 border-r border-gray-200 shrink-0">
                    <Phone className="w-4 h-4 text-gray-400" />
                    +242
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="06 123 4567"
                    value={telephoneLocal}
                    onChange={e => {
                      // Accepte aussi un numéro collé ou rempli automatiquement avec l'indicatif
                      // (« +242 06… », « 00242 06… ») : on ne garde que les 9 chiffres locaux.
                      let chiffres = e.target.value.replace(/\D/g, '')
                      if (chiffres.startsWith('00242')) chiffres = chiffres.slice(5)
                      else if (chiffres.length > 9 && chiffres.startsWith('242')) chiffres = chiffres.slice(3)
                      setTelephoneLocal(chiffres.slice(0, 9))
                    }}
                    className="flex-1 px-3 py-3 text-sm focus:outline-none bg-white min-w-0"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAutreIdentifiant(true)}
                  className="text-xs text-gray-400 hover:text-brand-500 mt-1.5 hover:underline"
                >
                  Utiliser un username ou un email à la place
                </button>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Username ou email
                </label>
                <div className="relative">
                  <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    autoComplete="username"
                    placeholder="monusername · email@…"
                    value={identifier}
                    onChange={e => setIdentifier(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl pl-9 pr-4 py-3 text-sm
                               focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAutreIdentifiant(false)}
                  className="text-xs text-gray-400 hover:text-brand-500 mt-1.5 hover:underline"
                >
                  Utiliser mon numéro de téléphone à la place
                </button>
              </div>
            )}

            {/* Mot de passe */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={mdpVisible ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl pl-9 pr-10 py-3 text-sm
                             focus:outline-none focus:ring-2 focus:ring-brand-400"
                />
                <button
                  type="button"
                  onClick={() => setMdpVisible(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400
                             hover:text-gray-600 transition-colors"
                  aria-label={mdpVisible ? 'Masquer' : 'Afficher'}
                >
                  {mdpVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Mot de passe oublié */}
            <div className="text-right">
              <Link
                to="/mot-de-passe-oublie"
                className="text-xs text-brand-500 hover:underline font-medium"
              >
                Mot de passe oublié ?
              </Link>
            </div>

            {/* Bouton connexion */}
            <button
              type="submit"
              disabled={submitting || !identifiantValide || !password}
              className="w-full bg-brand-500 text-white rounded-xl py-3.5 font-bold text-sm
                         hover:bg-brand-600 transition-colors disabled:opacity-60
                         flex items-center justify-center gap-2 min-h-[52px]"
            >
              {submitting && (
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10"
                          stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              {submitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>

          {/* Lien inscription */}
          <p className="text-center text-sm text-gray-500 mt-6">
            Pas encore de compte ?{' '}
            <Link to="/register" className="text-brand-500 font-semibold hover:underline">
              Créer un compte
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
