import { create } from 'zustand'
import { supabase } from '@/supabase/client'
import { avecDelaiMax } from '@/utils/avecDelaiMax'

// ------------------------------------------------------------
// Store Zustand — état d'authentification global (singleton)
// Partagé entre tous les composants sans Provider React
// ------------------------------------------------------------
// ── Génère un email interne à partir d'un numéro de téléphone ─
function phoneToFakeEmail(telephone) {
  const digits = telephone.replace(/[^0-9]/g, '')
  return `p${digits}@brazzaeats.local`
}

// ── Distingue une session réellement invalide/expirée d'un simple souci
// réseau — les deux se présentent comme une erreur sur _fetchProfile mais
// ne doivent pas être traités pareil (voir _fetchProfile ci-dessous).
function estErreurSessionInvalide(err) {
  const msg = (err?.message || '').toLowerCase()
  return err?.status === 401
    || err?.code === 'PGRST301'
    || msg.includes('jwt')
    || msg.includes('refresh token')
    || msg.includes('token is expired')
}

// ── Profil gardé sur le téléphone ─────────────────────────────
// Au démarrage, l'app s'affiche tout de suite avec le compte et le profil
// connus, puis les revérifie en arrière-plan. Avant, elle attendait le
// réseau (jusqu'à ~40 s sur réseau lent) derrière un écran de chargement.
const CLE_PROFIL = 'zf-profil'

function lireProfilGarde() {
  try { return JSON.parse(localStorage.getItem(CLE_PROFIL) || 'null') } catch { return null }
}
function garderProfil(profile) {
  try {
    if (profile) localStorage.setItem(CLE_PROFIL, JSON.stringify(profile))
    else localStorage.removeItem(CLE_PROFIL)
  } catch { /* stockage indisponible : sans gravité */ }
}
// Utilisateur de la session enregistrée par Supabase, lu sans aucun appel réseau
function lireUtilisateurGarde() {
  try {
    const brut = localStorage.getItem(supabase.auth.storageKey)
    return brut ? JSON.parse(brut)?.user ?? null : null
  } catch { return null }
}

const useAuthStore = create((set, get) => ({
  // ── État ────────────────────────────────────────────────
  session:  null,   // Session Supabase brute
  user:     null,   // auth.users (id, email…)
  profile:  null,   // Table profiles (nom, role, telephone…)
  role:     null,   // Raccourci : profile.role
  loading:  true,   // true pendant la vérification initiale
  error:    null,
  // true si le dernier chargement du profil a échoué pour une raison autre
  // qu'une session invalide (souci réseau probable) — distingue ce cas d'un
  // vrai rôle non autorisé pour éviter d'afficher "Accès refusé" à tort.
  profileError: false,

  // ── Résout un identifiant (email | téléphone | username) vers un email Supabase ─
  _resolveIdentifier: async (identifier) => {
    const s = identifier.trim()

    // Email classique
    if (s.includes('@')) return s

    // Numéro de téléphone (+242… ou 06…)
    if (/^[+\d][\d\s\-()]{5,}$/.test(s)) {
      return phoneToFakeEmail(s)
    }

    // Username : résolu côté serveur (voir login), le numéro n'est jamais renvoyé
    return null
  },

  // ── Chargement du profil depuis la table profiles ───────
  _fetchProfile: async (userId) => {
    // Retry jusqu'à 3 fois (race condition à l'inscription)
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise(r => setTimeout(r, 600))
      try {
        const { data, error } = await avecDelaiMax(
          supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
          8000
        )

        if (error) {
          console.error('[useAuth] Erreur profil :', error.message)
          if (estErreurSessionInvalide(error)) {
            // La session est réellement morte côté serveur (jeton expiré/
            // révoqué) — on nettoie tout pour renvoyer vers l'écran de
            // connexion plutôt que vers "Accès refusé", qui donnerait à
            // tort l'impression d'un problème de permissions.
            await supabase.auth.signOut().catch(() => {})
            garderProfil(null)
            set({ session: null, user: null, profile: null, role: null, profileError: false })
            return
          }
          // Erreur probablement réseau/transitoire (ex. juste après le
          // lancement de l'app) — on retente au lieu d'abandonner tout de
          // suite, comme pour le cas "pas encore de ligne" ci-dessous.
          continue
        }
        if (data) { set({ profile: data, role: data.role, profileError: false }); garderProfil(data); return }
      } catch (err) {
        console.error('[useAuth] Erreur profil :', err.message)
        continue
      }
    }
    // Toutes les tentatives ont échoué sans qu'il s'agisse d'une session
    // invalide (souci réseau probable, ex. juste après le lancement de
    // l'app, ou revalidation en arrière-plan au retour sur l'onglet). Si on
    // avait déjà un profil valide pour ce même utilisateur, on le garde tel
    // quel plutôt que de le vider — sinon une simple coupure réseau passagère
    // éjectait l'utilisateur de la page qu'il était en train de consulter.
    // profileError permet quand même à PrivateRoute de proposer un nouvel
    // essai si aucun profil n'a jamais pu être chargé.
    const dejaUnProfil = get().profile?.id === userId
    set(dejaUnProfil ? { profileError: true } : { profile: null, role: null, profileError: true })
  },

  // ── Connexion par username : la fonction serveur vérifie et renvoie la session
  _loginUsername: async (username, password) => {
    const { data, error } = await supabase.functions.invoke('connexion-username', { body: { username, password } })
    if (error || !data?.access_token) {
      const err = new Error('Invalid login credentials')
      set({ error: err.message })
      return { data: null, error: err }
    }
    const res = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
    if (res.error) { set({ error: res.error.message }); return { data: null, error: res.error } }
    return { data: res.data, error: null }
  },

  // ── Connexion : email, téléphone ou username ────────────
  login: async (identifier, password) => {
    set({ error: null })
    try {
      const email = await get()._resolveIdentifier(identifier)
      if (!email) return await get()._loginUsername(identifier.trim(), password)
      console.log('[Auth] Tentative connexion avec email résolu :', email)
      let { data, error } = await supabase.auth.signInWithPassword({ email, password })
      // Comptes créés avant la normalisation avec « 06… » sans +242 : leur
      // identifiant interne n'a pas l'indicatif. On réessaie avec ce format.
      const sansIndicatif = email.match(/^p242(\d{9})@brazzaeats\.local$/)
      if (error && sansIndicatif && /invalid login credentials/i.test(error.message)) {
        ;({ data, error } = await supabase.auth.signInWithPassword({ email: `p${sansIndicatif[1]}@brazzaeats.local`, password }))
      }
      if (error) {
        console.error('[Auth] Erreur Supabase :', error.message, error.status)
        throw error
      }
      console.log('[Auth] Connexion réussie, userId :', data.user?.id)
      return { data, error: null }
    } catch (err) {
      set({ error: err.message })
      return { data: null, error: err }
    }
  },

  // ── Inscription + création du profil ────────────────────
  register: async ({ nom, telephone, username, emailContact, password, role = 'client' }) => {
    set({ error: null })
    try {
      // Email interne dérivé du numéro de téléphone (utilisé par Supabase Auth,
      // distinct de l'email de contact optionnel saisi par l'utilisateur)
      const email = phoneToFakeEmail(telephone)

      // 0. Vérifier le username AVANT de créer le compte : sinon le compte de
      // connexion est créé mais la fiche profil échoue, et le numéro reste bloqué.
      const usernameSaisi = username?.trim()
      if (usernameSaisi) {
        const { data: dejaPris } = await supabase.rpc('resoudre_username', { p_username: usernameSaisi })
        if (dejaPris) throw new Error('Ce username est déjà utilisé. Choisissez-en un autre ou laissez le champ vide.')
      }

      // 1. Créer le compte dans auth.users
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { nom, telephone, role } },
      })
      if (authError) throw authError

      const userId = authData.user?.id
      if (!userId) throw new Error('Identifiant utilisateur introuvable après inscription.')

      // 2. Créer la ligne dans la table profiles
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: userId, nom, telephone, role,
            username: username?.trim() || null,
            email:    emailContact?.trim() || null,
          },
          { onConflict: 'id' }
        )
      if (profileError) {
        if (profileError.code === '23505' && /username/.test(profileError.message)) {
          throw new Error('Ce username est déjà utilisé. Choisissez-en un autre ou laissez le champ vide.')
        }
        throw profileError
      }

      return { data: authData, error: null }
    } catch (err) {
      set({ error: err.message })
      return { data: null, error: err }
    }
  },

  // ── Déconnexion ──────────────────────────────────────────
  logout: async () => {
    await supabase.auth.signOut()
    garderProfil(null)
    set({ session: null, user: null, profile: null, role: null, error: null, profileError: false })
  },
  // Réinitialisation du mot de passe : pas de flux en libre-service — la
  // personne contacte le support par WhatsApp (pages/auth/ForgotPassword),
  // qui réinitialise depuis l'admin (adminService.adminChangePassword).

  // ── Mise à jour profil ───────────────────────────────────
  updateProfile: async (updates) => {
    const { user } = get()
    if (!user) return { error: new Error('Non authentifié') }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single()
      if (error) throw error
      set({ profile: data, role: data.role })
      return { data, error: null }
    } catch (err) {
      return { data: null, error: err }
    }
  },
}))

// ------------------------------------------------------------
// Initialisation Auth — singleton avec nettoyage HMR
// getSession() pour la session existante + onAuthStateChange
// pour les événements suivants (login, logout, token refresh).
// import.meta.hot.dispose supprime l'ancienne souscription
// avant chaque rechargement HMR pour éviter les doublons.
// ------------------------------------------------------------

let _subscription = null

// Lien « Réinitialiser le mot de passe » reçu par e-mail : Supabase connecte
// l'utilisateur via l'URL (#...&type=recovery). On le capture avant que le
// client n'efface l'URL, pour l'envoyer choisir son nouveau mot de passe.
const PAGE_NOUVEAU_MDP = '/nouveau-mot-de-passe'
const _lienRecuperation = typeof window !== 'undefined'
  && /type=recovery/.test(window.location.hash + window.location.search)

function allerChoisirMotDePasse() {
  if (window.location.pathname !== PAGE_NOUVEAU_MDP) window.location.replace(PAGE_NOUVEAU_MDP)
}

async function bootstrapAuth() {
  // Nettoyage de l'éventuelle souscription précédente (HMR)
  if (_subscription) {
    _subscription.data.subscription.unsubscribe()
    _subscription = null
  }

  // 0. Affichage immédiat : compte et profil gardés sur le téléphone, sans réseau
  const userGarde = lireUtilisateurGarde()
  const profilGarde = lireProfilGarde()
  const affichageImmediat = !!(userGarde && profilGarde && profilGarde.id === userGarde.id)
  if (affichageImmediat) {
    useAuthStore.setState({ user: userGarde, profile: profilGarde, role: profilGarde.role, loading: false })
  }

  // 1. Vérifier la session (peut demander le réseau si le jeton doit être renouvelé)
  let session = null, error = null
  try {
    ;({ data: { session }, error } = await avecDelaiMax(supabase.auth.getSession()))
  } catch (err) {
    error = err
  }

  if (error && affichageImmediat) {
    // Réseau trop lent ou coupé : on garde l'affichage immédiat, la session sera
    // revalidée par onAuthStateChange dès que le réseau répond.
  } else if (error || !session) {
    if (!session) garderProfil(null)
    useAuthStore.setState({ session: null, user: null, profile: null, role: null, loading: false })
  } else {
    useAuthStore.setState({ session, user: session.user })
    await useAuthStore.getState()._fetchProfile(session.user.id)
    useAuthStore.setState({ loading: false })
    if (_lienRecuperation) allerChoisirMotDePasse()
  }

  // 2. Écouter les changements suivants (login, logout, refresh…)
  // Le travail est différé (setTimeout) : appeler Supabase directement dans
  // ce rappel bloque setSession() (verrou interne de supabase-js).
  _subscription = supabase.auth.onAuthStateChange((event, session) => {
    setTimeout(() => { surChangementSession(event, session) }, 0)
  })
}

async function surChangementSession(event, session) {
  {
    if (event === 'INITIAL_SESSION') return  // déjà géré ci-dessus
    if (event === 'PASSWORD_RECOVERY') allerChoisirMotDePasse()

    if (session) {
      // Supabase déclenche TOKEN_REFRESHED à chaque fois qu'un onglet revient
      // au premier plan (_onVisibilityChanged), même sans vrai changement de
      // compte. Ne repasser "loading" à true que pour une session réellement
      // nouvelle (connexion, changement de compte) — sinon chaque retour sur
      // l'onglet faisait disparaître toute la page derrière un spinner plein
      // écran le temps de recharger le profil, PrivateRoute bloquant tout
      // affichage tant que loading est true. On garde le profil déjà en
      // mémoire pendant la revalidation silencieuse en arrière-plan.
      const dejaConnecteMemeCompte = useAuthStore.getState().user?.id === session.user.id
      if (!dejaConnecteMemeCompte) useAuthStore.setState({ loading: true })
      useAuthStore.setState({ session, user: session.user })
      await useAuthStore.getState()._fetchProfile(session.user.id)
      useAuthStore.setState({ loading: false })
    } else {
      useAuthStore.setState({
        session: null,
        user:    null,
        profile: null,
        role:    null,
        loading: false,
      })
    }
  }
}

bootstrapAuth()

// Nettoyage Vite HMR : désabonner avant que le module soit remplacé
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (_subscription) {
      _subscription.data.subscription.unsubscribe()
      _subscription = null
    }
  })
}

// ------------------------------------------------------------
// Hook public : useAuth()
// Simple lecture du store — l'initialisation est déjà faite.
// ------------------------------------------------------------
export function useAuth() {
  return useAuthStore()
}

// Export du store nu pour les services qui en ont besoin hors composant
export { useAuthStore }
