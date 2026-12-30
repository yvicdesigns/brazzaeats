import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, MapPin, Check, Loader2, Tag, X, Gift, Wallet, LocateFixed, ImagePlus } from 'lucide-react'
import toast from 'react-hot-toast'
import { Geolocation } from '@capacitor/geolocation'
import { Capacitor } from '@capacitor/core'
import useCart, { useCartTempsPrep } from '@/hooks/useCart'
import { useAuth } from '@/hooks/useAuth'
import { createOrder, uploadPaymentProof, getFraisZandoDelivery } from '@/services/orderService'
import { validatePromoCode } from '@/services/promotionService'
import { getAdresses } from '@/services/adresseService'
import { formatCurrency } from '@/utils/formatCurrency'
import { getRestaurantById } from '@/services/restaurantService'
import { QUARTIERS_BRAZZAVILLE, QUARTIER_CENTRES, TARIFS } from '@/utils/constants'
import { distanceKm } from '@/utils/geo'

const LOGO_OPERATEUR = { MTN: '/logos/mtn-money.jpg', Airtel: '/logos/airtel-money.jpg' }

// ── Reverse geocoding (OpenStreetMap Nominatim, pas de clé requise) ──
// Sert uniquement à pré-remplir rue/quartier de CETTE commande à partir
// du GPS — ne touche jamais l'adresse enregistrée dans le profil du client.
function normaliser(txt) {
  return (txt ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '')
}

async function localiserAdresse(latitude, longitude) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=fr`
    )
    if (!res.ok) {
      console.warn('[GPS] Nominatim a répondu', res.status)
      return null
    }
    const { address: a } = await res.json()
    if (!a) return null
    // Plusieurs champs possibles selon la précision des données OpenStreetMap
    // à cet endroit précis — plus on en essaie, moins on rate un quartier
    // pourtant correctement couvert par ailleurs.
    const candidats = [
      a.suburb, a.neighbourhood, a.quarter, a.city_district, a.town, a.borough, a.city,
    ].filter(Boolean)
    const quartier = QUARTIERS_BRAZZAVILLE.find(q =>
      candidats.some(c => normaliser(c).includes(normaliser(q)) || normaliser(q).includes(normaliser(c)))
    )
    if (!quartier) {
      console.warn('[GPS] Quartier non reconnu par OpenStreetMap — candidats:', candidats)
    }
    return { rue: a.road || null, quartier: quartier ?? null }
  } catch (err) {
    console.warn('[GPS] Échec reverse geocoding :', err)
    return null
  }
}

// ── Secours local : quartier le plus proche à vol d'oiseau ───────────
// N'intervient que si OpenStreetMap n'a pas su identifier le quartier
// (certains quartiers de Brazzaville n'y sont pas cartographiés comme
// zones distinctes — voir le commentaire sur QUARTIER_CENTRES). Un rayon
// maximal évite de proposer un quartier "le plus proche" à quelqu'un qui
// se trouve en réalité loin de Brazzaville — mieux vaut alors avouer
// qu'on ne sait pas que de deviner faux.
const RAYON_SECOURS_KM = 12

function quartierParProximite(latitude, longitude) {
  let meilleur = null
  let meilleureDistance = Infinity
  for (const [nom, centre] of Object.entries(QUARTIER_CENTRES)) {
    const d = distanceKm({ lat: latitude, lng: longitude }, centre)
    if (d < meilleureDistance) { meilleureDistance = d; meilleur = nom }
  }
  return meilleureDistance <= RAYON_SECOURS_KM ? meilleur : null
}

// ── Avantages par niveau de fidélité ──────────────────────
// Plafond des plats payables en espèces pour une livraison Zando Delivery (F CFA) : au-delà,
// le livreur ne peut pas avancer l'argent au restaurant.
const PLAFOND_ESPECES_LIVRAISON = 15000

const AVANTAGES_TIER = {
  Bronze:  { remisePct: 0,  label: null },
  Argent:  { remisePct: 0,  label: null },
  Or:      { remisePct: 5,  label: '🥇 Avantage Or — 5% de réduction' },
  Platine: { remisePct: 10, label: '💎 Avantage Platine — 10% de réduction' },
}

function getTierNom(points) {
  if (points >= 2000) return 'Platine'
  if (points >= 1000) return 'Or'
  if (points >= 500)  return 'Argent'
  return 'Bronze'
}

// ── Validation Zod ─────────────────────────────────────────
const schema = z
  .object({
    type:         z.enum(['livraison', 'retrait']),
    rue:          z.string().optional(),
    quartier:     z.string().optional(),
    indication:   z.string().optional(),
    modePaiement: z.enum(['cash', 'mobile_money']),
    operateur:    z.string().optional(),
    notes:        z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.type === 'livraison' && (!d.rue || d.rue.trim().length < 4 || !d.quartier)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rue'], message: 'Rue et quartier requis pour la livraison' })
    }
    if (d.modePaiement === 'mobile_money' && !d.operateur) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['operateur'], message: 'Choisissez un opérateur' })
    }
  })

// ══════════════════════════════════════════════════════════
// Modal paiement Mobile Money — transfert manuel vers le restaurant
// ══════════════════════════════════════════════════════════
function ModalMobileMoney({ operateur, montant, courseAuLivreur = 0, numeroResto, restaurantNom, clientId, onSuccess, onClose }) {
  const isMTN  = operateur === 'MTN'
  const couleur = isMTN ? 'bg-yellow-400' : 'bg-red-500'
  const nomOp   = isMTN ? 'MTN Mobile Money' : 'Airtel Money'
  const numAff  = numeroResto?.replace(/(.{2})(?=.)/g, '$1 ')

  const [preuveUrl,    setPreuveUrl]    = useState(null)
  const [preuveApercu, setPreuveApercu] = useState(null)
  const [envoiPreuve,  setEnvoiPreuve]  = useState(false)

  async function handlePreuveChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) { toast.error('Image trop lourde (max 8 Mo)'); return }

    setPreuveApercu(URL.createObjectURL(file))
    setPreuveUrl(null)
    setEnvoiPreuve(true)
    const { url, error } = await uploadPaymentProof(file, clientId)
    setEnvoiPreuve(false)

    if (error) { toast.error("Impossible d'envoyer l'image, réessayez"); setPreuveApercu(null); return }
    setPreuveUrl(url)
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center">
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm overflow-y-auto
                    max-h-[92dvh] shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Header opérateur */}
        <div className={`${couleur} px-6 pt-5 pb-4 text-center`}>
          <img src={LOGO_OPERATEUR[operateur]} alt={nomOp} className="h-16 mx-auto rounded-xl shadow-sm" />
        </div>

        <div className="p-6 space-y-5">
          <div className="text-center">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Montant à envoyer</p>
            <p className="text-4xl font-black text-gray-900 tabular-nums">
              {formatCurrency(montant)}
            </p>
            {courseAuLivreur > 0 && (
              <p className="mt-2 text-sm font-semibold text-amber-800 bg-amber-50 rounded-xl px-3 py-2">
                💵 La livraison ({formatCurrency(courseAuLivreur)}) se paie en espèces au livreur, à la réception.
              </p>
            )}
          </div>

          <div className="bg-gray-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-400 mb-0.5">Numéro {operateur} de {restaurantNom}</p>
            <p className="font-bold text-gray-800 text-xl tracking-widest">
              +242 {numAff}
            </p>
          </div>

          <div className="bg-brand-50 rounded-xl p-4 text-sm text-brand-800 leading-relaxed">
            <p className="font-semibold mb-1">Comment envoyer l'argent :</p>
            <p>
              1. Depuis votre téléphone, envoyez {formatCurrency(montant)} via {nomOp} au numéro
              ci-dessus.<br />
              2. {nomOp} vous envoie un SMS de confirmation — prenez-en une capture d'écran.<br />
              3. Ajoutez cette capture ci-dessous, puis confirmez.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-700 mb-2">
              Capture du SMS de confirmation *
            </p>
            <label
              className="flex flex-col items-center justify-center gap-2 border-2 border-dashed
                         border-gray-300 rounded-xl p-4 cursor-pointer hover:border-brand-300
                         transition-colors min-h-[96px]"
            >
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePreuveChange}
              />
              {preuveApercu ? (
                <img src={preuveApercu} alt="Capture du paiement" className="max-h-40 rounded-lg object-contain" />
              ) : (
                <>
                  <ImagePlus className="w-6 h-6 text-gray-400" />
                  <span className="text-xs text-gray-500">Ajouter une capture d'écran</span>
                </>
              )}
              {envoiPreuve && <Loader2 className="w-4 h-4 animate-spin text-brand-500" />}
              {preuveUrl && !envoiPreuve && (
                <span className="text-xs text-green-600 font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Capture ajoutée — touchez pour changer
                </span>
              )}
            </label>
          </div>

          <button
            onClick={() => onSuccess(preuveUrl)}
            disabled={!preuveUrl || envoiPreuve}
            className={`w-full py-4 rounded-xl font-bold text-base text-white transition-colors
              disabled:opacity-50 disabled:cursor-not-allowed
              ${isMTN ? 'bg-yellow-400 hover:bg-yellow-500' : 'bg-red-500 hover:bg-red-600'}`}
          >
            J'ai envoyé le paiement
          </button>

          <button
            onClick={onClose}
            className="w-full py-3 text-gray-500 text-sm font-medium hover:text-gray-700"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════
// Page Checkout principale
// ══════════════════════════════════════════════════════════
export default function Checkout() {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { items, restaurantId, clearCart } = useCart()
  const tempsPrep = useCartTempsPrep()

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver:      zodResolver(schema),
    defaultValues: { type: 'livraison', modePaiement: 'cash' },
  })

  const [envoi,          setEnvoi]          = useState(false)
  const [modalMM,        setModalMM]        = useState(false)
  const [paramsCommande, setParamsCommande] = useState(null)
  const [codeInput,      setCodeInput]      = useState('')
  const [promoApplied,   setPromoApplied]   = useState(null) // { promo, remise }
  const [validating,     setValidating]     = useState(false)
  const [utiliserSolde,  setUtiliserSolde]  = useState(false)
  const [position,       setPosition]       = useState(null) // { latitude, longitude }
  const [chargementGPS,  setChargementGPS]  = useState(false)
  const [restaurant,     setRestaurant]     = useState(null)
  // Prix réel de la course quand le restaurant est livré par Zando Delivery (selon la distance) :
  // null = adresse pas encore saisie ; 'calcul' pendant la demande ; { frais } ; { forfait } (restaurant
  // non livré par Zando Delivery) ; { indisponible } ; { erreur }.
  const [fraisZando,     setFraisZando]     = useState(null)
  const [essaiFrais,     setEssaiFrais]     = useState(0)
  // Livraison directe (option payante de Zando Delivery) : le livreur ne transporte que cette commande.
  const [livraisonDirecte, setLivraisonDirecte] = useState(false)

  const type         = watch('type')
  const quartier     = watch('quartier')
  const modePaiement = watch('modePaiement')
  const operateur    = watch('operateur')

  // ── Numéros Mobile Money du restaurant (pas ceux du client) ──
  const numerosOperateur = {
    MTN:    restaurant?.mtn_momo_numero || null,
    Airtel: restaurant?.airtel_money_numero || null,
  }
  const operateursDisponibles = ['MTN', 'Airtel'].filter(op => numerosOperateur[op])
  const mobileMoneyDisponible = operateursDisponibles.length > 0

  useEffect(() => {
    if (!restaurantId) return
    getRestaurantById(restaurantId).then(({ data }) => setRestaurant(data))
  }, [restaurantId])

  // Restaurant livré par Zando Delivery : le prix de la livraison dépend de la distance. On le
  // demande dès que l'adresse est connue (position GPS ou quartier). Pas de prix tant qu'elle manque.
  useEffect(() => {
    if (type !== 'livraison' || !restaurantId || (!position && !quartier)) {
      setFraisZando(null)
      return
    }
    let annule = false
    setFraisZando('calcul')
    const minuteur = setTimeout(() => {
      getFraisZandoDelivery(restaurantId, { position, quartier }).then(res => {
        if (!annule) setFraisZando(res)
      })
    }, 400)
    return () => {
      annule = true
      clearTimeout(minuteur)
    }
  }, [restaurantId, type, quartier, position, essaiFrais])

  // Retombe sur "espèces" si Mobile Money n'est pas configuré par ce restaurant
  useEffect(() => {
    if (restaurant && !mobileMoneyDisponible && modePaiement === 'mobile_money') {
      setValue('modePaiement', 'cash')
    }
  }, [restaurant, mobileMoneyDisponible, modePaiement, setValue])

  const sousTotal         = items.reduce((s, i) => s + i.prix * i.quantite, 0)
  const livraisonGratuite = promoApplied?.promo?._source === 'platform' && promoApplied?.promo?.type === 'livraison_gratuite'
  const calculFraisEnCours    = fraisZando === 'calcul'
  const livraisonIndisponible = type === 'livraison' && fraisZando?.indisponible === true
  const erreurPrixLivraison   = type === 'livraison' && typeof fraisZando?.erreur === 'string'
  const fraisDeBase           = typeof fraisZando?.frais === 'number' ? fraisZando.frais
    : fraisZando?.forfait ? TARIFS.FRAIS_LIVRAISON_BASE : 0
  // Prix de la livraison pas encore connu (adresse manquante, calcul en cours ou échoué) : on n'affiche
  // ni n'encaisse de montant inventé, et la commande attend le vrai prix.
  const prixLivraisonInconnu  = type === 'livraison' && !livraisonGratuite
    && typeof fraisZando?.frais !== 'number' && !fraisZando?.forfait
  // Proposée seulement quand Zando Delivery livre et en donne le prix ; pas avec une livraison offerte.
  const supplementDirect      = (type === 'livraison' && !livraisonGratuite && typeof fraisZando?.frais === 'number')
    ? (fraisZando.supplementDirect ?? null) : null
  const directChoisie         = livraisonDirecte && supplementDirect !== null
  const fraisLivraison    = type === 'retrait' ? 0 : (livraisonGratuite ? 0 : fraisDeBase + (directChoisie ? supplementDirect : 0))
  const remise            = promoApplied?.remise ?? 0

  // Remise fidélité (Or = 5%, Platine = 10%)
  const tierNom        = getTierNom(profile?.points_fidelite ?? 0)
  const avantage       = AVANTAGES_TIER[tierNom]
  const remiseFidelite = avantage.remisePct > 0
    ? Math.round(sousTotal * avantage.remisePct / 100)
    : 0

  // Solde disponible et montant utilisé
  const soldeDisponible = profile?.solde ?? 0
  const totalAvantSolde = Math.max(0, sousTotal + fraisLivraison - remise - remiseFidelite)
  const soldeUtilise    = utiliserSolde ? Math.min(soldeDisponible, totalAvantSolde) : 0
  const total           = Math.max(0, totalAvantSolde - soldeUtilise)

  // Livraison par Zando Delivery payée par Mobile Money : le client envoie le repas au restaurant
  // et remet la course en espèces au livreur (le restaurant ne garde jamais l'argent du livreur).
  const courseAuLivreur = (
    type === 'livraison' && modePaiement === 'mobile_money' &&
    typeof fraisZando?.frais === 'number' && fraisLivraison > 0 && total > fraisLivraison
  ) ? fraisLivraison : 0
  const montantMobileMoney = total - courseAuLivreur

  // Livraison par Zando Delivery payée en espèces : le livreur avance le prix des plats au
  // restaurant avec sa caisse de départ. Au-dessus du plafond (décision du porteur du projet,
  // 4 décembre 2026), il ne peut pas avancer : le repas se paie par Mobile Money au restaurant.
  const prixDesPlats      = Math.max(0, sousTotal - remise - remiseFidelite)
  const auDessusDuPlafond = (
    type === 'livraison' && typeof fraisZando?.frais === 'number' && prixDesPlats > PLAFOND_ESPECES_LIVRAISON
  )
  // Compte privé d'espèces par l'administration (commande refusée sans raison à la porte).
  const especesBloquees    = type === 'livraison' && profile?.especes_bloquees === true
  const especesImpossibles = auDessusDuPlafond || especesBloquees
  const paiementImpossible = especesImpossibles && !mobileMoneyDisponible

  useEffect(() => {
    if (especesImpossibles && mobileMoneyDisponible && modePaiement === 'cash') {
      setValue('modePaiement', 'mobile_money')
    }
  }, [especesImpossibles, mobileMoneyDisponible, modePaiement, setValue])

  async function appliquerCode() {
    const code = codeInput.trim().toUpperCase()
    if (!code) return
    setValidating(true)
    const { promo, remise, error } = await validatePromoCode(code, restaurantId, sousTotal)
    setValidating(false)
    if (error) { toast.error(error); return }
    setPromoApplied({ promo, remise })
    toast.success(`Code appliqué — −${formatCurrency(remise)}`)
  }

  function retirerCode() {
    setPromoApplied(null)
    setCodeInput('')
  }

  // ── Pré-remplit rue/quartier avec l'adresse par défaut du profil ────
  // Le client n'a pas à retaper une adresse déjà enregistrée. Le GPS
  // (handleUtiliserPosition) peut ensuite l'ajuster pour cette commande
  // précise, sans jamais modifier l'adresse enregistrée elle-même.
  useEffect(() => {
    if (!user?.id) return
    let annule = false
    getAdresses(user.id).then(({ data }) => {
      if (annule || !data?.length) return
      const defaut = data.find(a => a.is_default) ?? data[0]
      setValue('rue', defaut.rue)
      setValue('quartier', defaut.quartier)
      if (defaut.indication) setValue('indication', defaut.indication)
    })
    return () => { annule = true }
  }, [user?.id, setValue])

  // ── Redirige si panier vide (dans useEffect pour éviter navigate pendant le rendu)
  // Ignoré juste après une commande réussie — clearCart() viderait sinon la course
  // avec la redirection vers /suivi/:id et renverrait l'utilisateur à l'accueil.
  const commandePasseeRef = useRef(false)
  useEffect(() => {
    if (items.length === 0 && !commandePasseeRef.current) navigate('/', { replace: true })
  }, [items.length, navigate])

  // ── Soumission finale (après confirmation paiement) ─────
  async function soumettre(params) {
    setEnvoi(true)
    const { data, error } = await createOrder(params)
    setEnvoi(false)

    if (error) {
      toast.error(`Erreur : ${error}`)
      return
    }

    commandePasseeRef.current = true

    // Navigue d'abord, vide le panier ensuite : si clearCart() s'exécute
    // avant la navigation, le total recalculé (panier vide) s'affiche
    // brièvement sur cet écran avant que la redirection ne prenne effet
    // (ex. total réduit aux seuls frais de livraison pendant une frame).
    toast.success('Commande envoyée ! 🎉')
    navigate(`/suivi/${data.id}`, { replace: true })
    clearCart()
  }

  // ── Capture de la position GPS ──────────────────────────
  async function handleUtiliserPosition() {
    setChargementGPS(true)
    try {
      // requestPermissions n'existe que sur l'app mobile : sur le web, il
      // lève toujours une erreur. Le navigateur demande l'autorisation lui-même.
      if (Capacitor.isNativePlatform()) {
        const permission = await Geolocation.requestPermissions()
        if (permission.location === 'denied') {
          toast.error("Localisation refusée. Active-la dans les réglages du téléphone.")
          return
        }
      }
      const { coords } = await Geolocation.getCurrentPosition({
        // Un ordinateur n'a pas de GPS : la haute précision le fait souvent
        // échouer. On ne la demande que sur téléphone.
        enableHighAccuracy: Capacitor.isNativePlatform(),
        timeout: 15000,
        maximumAge: 0, // jamais une position mise en cache par l'OS — toujours une lecture fraîche
      })
      setPosition({ latitude: coords.latitude, longitude: coords.longitude })

      // Ajuste rue/quartier pour CETTE commande selon la position réelle
      // (utile si le client commande depuis un autre endroit que son adresse
      // habituelle) — l'adresse enregistrée dans le profil n'est jamais modifiée.
      const lieu = await localiserAdresse(coords.latitude, coords.longitude)
      if (lieu?.rue) setValue('rue', lieu.rue, { shouldValidate: true })

      // Si OpenStreetMap n'a pas su identifier le quartier (plusieurs quartiers
      // de Brazzaville n'y sont pas cartographiés comme zones distinctes),
      // on calcule nous-mêmes le quartier le plus proche de la position réelle.
      const quartierEstime = lieu?.quartier ? null : quartierParProximite(coords.latitude, coords.longitude)
      const quartierFinal = lieu?.quartier ?? quartierEstime

      if (quartierFinal) {
        setValue('quartier', quartierFinal, { shouldValidate: true })
        toast.success(
          quartierEstime
            ? `Position enregistrée — quartier estimé : ${quartierFinal} (à vérifier)`
            : `Position enregistrée — ${quartierFinal} ✓`
        )
      } else {
        // Important : ne JAMAIS laisser croire que le quartier affiché (souvent
        // l'adresse par défaut du profil, pré-remplie avant même ce clic) a été
        // confirmé par le GPS. Sans ce message, un échec silencieux de détection
        // se confond avec un quartier "retrouvé" par erreur — c'est le bug qui
        // faisait croire que le GPS renvoyait toujours l'ancien quartier.
        toast(
          "Position GPS enregistrée, mais le quartier n'a pas pu être détecté " +
          'automatiquement — vérifiez qu\'il est correct ci-dessous.',
          { icon: '📍', duration: 5000 }
        )
      }
    } catch (err) {
      const refus = err?.code === 1 || /denied|refus/i.test(err?.message ?? '')
      toast.error(
        refus
          ? (Capacitor.isNativePlatform()
              ? "Localisation refusée. Active-la dans les réglages du téléphone."
              : "Localisation bloquée par le navigateur. Autorisez-la via le cadenas à gauche de l'adresse du site.")
          : "Impossible de récupérer votre position. Vous pouvez saisir votre adresse à la main."
      )
    } finally {
      setChargementGPS(false)
    }
  }

  // ── Traitement du formulaire ────────────────────────────
  async function onSubmit(donnees) {
    if (!user) {
      toast.error('Vous devez être connecté pour commander')
      navigate('/login')
      return
    }

    if (donnees.type === 'livraison' && calculFraisEnCours) {
      toast.error('Calcul des frais de livraison en cours, réessayez dans un instant')
      return
    }
    if (donnees.type === 'livraison' && livraisonIndisponible) {
      toast.error(fraisZando.raison)
      return
    }
    if (donnees.type === 'livraison' && prixLivraisonInconnu) {
      toast.error(erreurPrixLivraison ? fraisZando.erreur : 'Indiquez votre adresse pour calculer le prix de la livraison')
      return
    }

    const adresseLivraison =
      donnees.type === 'livraison'
        ? {
            rue: donnees.rue.trim(),
            quartier: donnees.quartier,
            indication: donnees.indication?.trim() || '',
            ...(position ? { latitude: position.latitude, longitude: position.longitude } : {}),
          }
        : null

    const params = {
      clientId:         user.id,
      restaurantId,
      items:            items.map(i => ({
        menu_item_id:   i.id,
        nom:            i.nom,
        quantite:       i.quantite,
        prix_unitaire:  i.prix,
      })),
      type:             donnees.type,
      modePaiement:     donnees.modePaiement,
      operateurPaiement: donnees.modePaiement === 'mobile_money' ? donnees.operateur : null,
      adresseLivraison,
      notes:            donnees.notes?.trim() || null,
      fraisLivraison,
      livraisonDirecte: directChoisie,
      // Livré par Zando Delivery et payé par Mobile Money : on écrit toujours la part à remettre
      // au livreur, même 0 (Zandofood paie alors la course). Sinon rien.
      fraisLivraisonAuLivreur: (donnees.type === 'livraison' && donnees.modePaiement === 'mobile_money' && typeof fraisZando?.frais === 'number') ? courseAuLivreur : null,
      remise:           remise + remiseFidelite,
      soldeUtilise,
      livraisonGratuite,
      promoId:          promoApplied?.promo?.id ?? null,
      promoNbActuel:    promoApplied?.promo?.nb_utilisations ?? 0,
      promoSource:      promoApplied?.promo?._source ?? 'restaurant',
      promoCode:        promoApplied?.promo?.code ?? null,
    }

    if (donnees.modePaiement === 'mobile_money') {
      setParamsCommande(params)
      setModalMM(true)
      return
    }

    await soumettre(params)
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-10">

      {/* ── En-tête ─────────────────────────────────────── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-12 pb-4 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          aria-label="Retour"
          className="p-2 -ml-2 active:scale-90 transition-transform"
        >
          <ArrowLeft className="w-6 h-6 text-gray-700" />
        </button>
        <h1 className="font-bold text-gray-900 text-lg">Finaliser la commande</h1>
      </header>

      <form onSubmit={handleSubmit(onSubmit, (errs) => {
        console.error('Validation:', errs)
        toast.error('Veuillez remplir tous les champs requis')
      })} className="px-4 pt-4 space-y-4">

        {/* ── Mode de récupération ────────────────────── */}
        <fieldset className="bg-white rounded-xl p-4 shadow-sm">
          <legend className="font-semibold text-gray-800 mb-3">Mode de récupération</legend>
          <div className="grid grid-cols-2 gap-3">
            {[
              { val: 'livraison', emoji: '🛵', titre: 'Livraison', sub: 'Selon la distance' },
              { val: 'retrait',   emoji: '🏪', titre: 'Retrait',   sub: 'Gratuit' },
            ].map(({ val, emoji, titre, sub }) => (
              <label
                key={val}
                className={`flex flex-col items-center p-4 rounded-xl border-2 cursor-pointer
                  transition-all active:scale-[0.97]
                  ${type === val
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-gray-200 bg-white hover:border-brand-200'
                  }`}
              >
                <input type="radio" value={val} {...register('type')} className="sr-only" />
                <span className="text-2xl mb-1">{emoji}</span>
                <span className={`text-sm font-bold ${type === val ? 'text-brand-600' : 'text-gray-700'}`}>
                  {titre}
                </span>
                <span className={`text-xs mt-0.5 ${val === 'retrait' ? 'text-green-500' : 'text-gray-400'}`}>
                  {sub}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* ── Adresse de livraison ─────────────────────── */}
        {type === 'livraison' && (
          <div className="bg-white rounded-xl p-4 shadow-sm space-y-3">
            <h2 className="font-semibold text-gray-800 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand-500" />
              Adresse de livraison
            </h2>

            <button
              type="button"
              onClick={handleUtiliserPosition}
              disabled={chargementGPS}
              className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm
                         font-semibold transition-colors disabled:opacity-60 ${
                position
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-brand-50 text-brand-600 border border-brand-200 hover:bg-brand-100'
              }`}
            >
              {chargementGPS
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : position
                  ? <Check className="w-4 h-4" />
                  : <LocateFixed className="w-4 h-4" />
              }
              {chargementGPS
                ? 'Localisation en cours...'
                : position
                  ? 'Position GPS enregistrée'
                  : 'Utiliser ma position GPS'}
            </button>
            <p className="text-xs text-gray-400 -mt-1">
              Recommandé — le livreur sera guidé précisément jusqu'à vous, en plus de l'adresse écrite.
            </p>

            <div>
              <input
                {...register('rue')}
                placeholder="Rue / Avenue *"
                className={`w-full border rounded-xl px-4 py-3 text-sm focus:outline-none
                  focus:ring-2 focus:ring-brand-300
                  ${errors.rue ? 'border-red-400 bg-red-50' : 'border-gray-200'}`}
              />
              {errors.rue && (
                <p className="text-red-500 text-xs mt-1">{errors.rue.message}</p>
              )}
            </div>

            <div>
              <select
                {...register('quartier')}
                className={`w-full border rounded-xl px-4 py-3 text-sm focus:outline-none
                  focus:ring-2 focus:ring-brand-300 bg-white
                  ${errors.quartier ? 'border-red-400' : 'border-gray-200'}`}
              >
                <option value="">Sélectionner un quartier *</option>
                {QUARTIERS_BRAZZAVILLE.map(q => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
              {errors.quartier && (
                <p className="text-red-500 text-xs mt-1">Veuillez sélectionner un quartier</p>
              )}
            </div>

            <input
              {...register('indication')}
              placeholder="Indication (couleur portail, landmark…)"
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm
                         focus:outline-none focus:ring-2 focus:ring-brand-300"
            />
          </div>
        )}

        {/* ── Mode de paiement ────────────────────────── */}
        <fieldset className="bg-white rounded-xl p-4 shadow-sm">
          <legend className="font-semibold text-gray-800 mb-3">Mode de paiement</legend>
          <div className="space-y-2">
            {/* Cash — affiché en premier */}
            {[
              ...(especesImpossibles
                ? []
                : [{ val: 'cash',     emoji: '💵', titre: 'Espèces',       sub: 'Paiement à la livraison' }]),
              ...(mobileMoneyDisponible
                ? [{ val: 'mobile_money', emoji: '📱', titre: 'Mobile Money', sub: operateursDisponibles.join(' ou ') }]
                : []),
            ].map(({ val, emoji, titre, sub }) => (
              <label
                key={val}
                className={`flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer
                  transition-all active:scale-[0.98]
                  ${modePaiement === val
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-gray-200 hover:border-brand-200'
                  }`}
              >
                <input type="radio" value={val} {...register('modePaiement')} className="sr-only" />
                <span className="text-2xl">{emoji}</span>
                <div>
                  <p className={`font-semibold text-sm ${modePaiement === val ? 'text-brand-700' : 'text-gray-800'}`}>
                    {titre}
                  </p>
                  <p className="text-xs text-gray-400">{sub}</p>
                </div>
              </label>
            ))}
          </div>

          {especesImpossibles && (
            <p className="mt-3 text-xs font-semibold text-amber-900 bg-amber-50 rounded-xl px-3 py-2">
              ℹ️ {especesBloquees
                ? 'Le paiement en espèces n\'est plus disponible pour votre compte : le repas se paie par Mobile Money au restaurant.'
                : `Au-dessus de ${formatCurrency(PLAFOND_ESPECES_LIVRAISON)} de plats, le repas se paie par Mobile Money au restaurant.`}
              {paiementImpossible
                ? (especesBloquees
                    ? ' Ce restaurant n\'accepte pas encore le Mobile Money : choisissez le retrait sur place.'
                    : ' Ce restaurant n\'accepte pas encore le Mobile Money : réduisez votre commande ou choisissez le retrait sur place.')
                : ' Seule la livraison se paie en espèces au livreur.'}
            </p>
          )}

          {/* Choix de l'opérateur Mobile Money */}
          {modePaiement === 'mobile_money' && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {operateursDisponibles.map(op => (
                  <label
                    key={op}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 cursor-pointer
                      transition-all active:scale-[0.97]
                      ${operateur === op
                        ? op === 'MTN' ? 'border-yellow-400 bg-yellow-50' : 'border-red-400 bg-red-50'
                        : 'border-gray-200 hover:border-gray-300'
                      }`}
                  >
                    <input type="radio" value={op} {...register('operateur')} className="sr-only" />
                    <img src={LOGO_OPERATEUR[op]} alt={op} className="h-9 w-auto rounded-md" />
                  </label>
                ))}
              </div>
              {errors.operateur && (
                <p className="text-red-500 text-xs">{errors.operateur.message}</p>
              )}

              {operateur && (
                <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2.5 leading-relaxed">
                  Vous enverrez l'argent au numéro {operateur} du restaurant — les détails et le
                  numéro exact s'affichent à la confirmation.
                </p>
              )}
            </div>
          )}
        </fieldset>

        {/* ── Instructions spéciales ───────────────────── */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h2 className="font-semibold text-gray-800 mb-2">Instructions spéciales</h2>
          <textarea
            {...register('notes')}
            placeholder="Ex : Sans piment, allergie aux arachides, sonner 2 fois…"
            rows={3}
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm
                       resize-none focus:outline-none focus:ring-2 focus:ring-brand-300"
          />
        </div>

        {/* ── Mon solde ────────────────────────────────── */}
        {soldeDisponible > 0 && (
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <label className="flex items-center justify-between cursor-pointer gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-green-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-800 text-sm">Utiliser mon solde</p>
                  <p className="text-xs text-green-600 font-semibold mt-0.5">
                    {formatCurrency(soldeDisponible)} disponibles
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUtiliserSolde(v => !v)}
                className={`relative w-12 h-6 rounded-full transition-colors shrink-0 ${
                  utiliserSolde ? 'bg-green-500' : 'bg-gray-200'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                  utiliserSolde ? 'translate-x-6' : 'translate-x-0.5'
                }`} />
              </button>
            </label>
            {utiliserSolde && (
              <div className="mt-3 bg-green-50 rounded-xl px-3 py-2 text-xs text-green-700 font-medium">
                {soldeUtilise >= totalAvantSolde
                  ? `✓ Commande entièrement couverte par votre solde`
                  : `✓ ${formatCurrency(soldeUtilise)} déduits — reste ${formatCurrency(total)} à payer`
                }
              </div>
            )}
          </div>
        )}

        {/* ── Code promo ───────────────────────────────── */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <Tag className="w-4 h-4 text-brand-500" />
            Code promo
          </h2>
          {promoApplied ? (
            <div className="flex items-center justify-between bg-green-50 border border-green-200
                            rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-bold text-green-700 font-mono">{promoApplied.promo.code}</p>
                <p className="text-xs text-green-600 mt-0.5">−{formatCurrency(remise)} appliqués</p>
              </div>
              <button onClick={retirerCode} className="p-2.5 hover:bg-green-100 active:scale-90 rounded-lg transition-all">
                <X className="w-4 h-4 text-green-600" />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={codeInput}
                onChange={e => setCodeInput(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), appliquerCode())}
                placeholder="Ex: BIENVENUE20"
                maxLength={20}
                className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono
                           uppercase focus:outline-none focus:ring-2 focus:ring-brand-300"
              />
              <button
                type="button"
                onClick={appliquerCode}
                disabled={validating || !codeInput.trim()}
                className="bg-brand-500 text-white px-4 py-2.5 rounded-xl text-sm font-bold
                           hover:bg-brand-600 disabled:opacity-50 transition-colors
                           flex items-center gap-1.5 min-w-[5rem] justify-center"
              >
                {validating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Appliquer'}
              </button>
            </div>
          )}
        </div>

        {/* ── Récapitulatif ────────────────────────────── */}
        <div className="bg-white rounded-xl p-4 shadow-sm space-y-2">
          <h2 className="font-semibold text-gray-800 mb-1">Récapitulatif</h2>
          {items.map(item => (
            <div key={item.id} className="flex justify-between text-sm text-gray-600">
              <span className="truncate pr-2">{item.quantite}× {item.nom}</span>
              <span className="shrink-0 tabular-nums">{formatCurrency(item.prix * item.quantite)}</span>
            </div>
          ))}
          <div className="border-t border-gray-100 pt-2 flex justify-between text-sm text-gray-500">
            <span>Frais de livraison</span>
            <span className={`tabular-nums ${livraisonGratuite ? 'line-through' : ''}`}>
              {type === 'retrait' ? 'Gratuit' : livraisonGratuite ? (
                <span className="text-green-600 font-semibold no-underline not-italic">Offerts 🎉</span>
              ) : calculFraisEnCours ? 'Calcul…'
                : erreurPrixLivraison ? 'Indisponible'
                : prixLivraisonInconnu ? 'Selon votre adresse'
                : formatCurrency(fraisLivraison)}
            </span>
          </div>
          {type === 'livraison' && typeof fraisZando?.frais === 'number' && !livraisonGratuite && (
            <p className="text-xs text-gray-400">
              Calculés selon la distance{fraisZando.distanceKm ? ` (${String(fraisZando.distanceKm).replace('.', ',')} km)` : ''}.
            </p>
          )}
          {supplementDirect !== null && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-800">
                  Livraison directe (+{formatCurrency(supplementDirect)})
                </p>
                <p className="text-xs text-gray-500">
                  Votre livreur ne transporte que votre commande, sans autre arrêt en chemin.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={directChoisie}
                aria-label="Livraison directe"
                onClick={() => setLivraisonDirecte(v => !v)}
                className={`relative w-12 h-6 rounded-full transition-colors shrink-0 ${
                  directChoisie ? 'bg-green-500' : 'bg-gray-200'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                  directChoisie ? 'translate-x-6' : 'translate-x-0.5'
                }`} />
              </button>
            </div>
          )}
          {erreurPrixLivraison && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3">
              <p className="text-sm text-red-700">
                {fraisZando.erreur} Réessayez, ou choisissez le retrait sur place.
              </p>
              <button
                type="button"
                onClick={() => setEssaiFrais(n => n + 1)}
                className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-red-700 border border-red-200"
              >
                Réessayer
              </button>
            </div>
          )}
          {livraisonIndisponible && (
            <p className="text-sm text-red-600 font-medium">
              {fraisZando.raison} Choisissez le retrait sur place ou une autre adresse.
            </p>
          )}
          {soldeUtilise > 0 && (
            <div className="flex justify-between text-sm text-green-600 font-medium">
              <span className="flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5" />
                Mon solde
              </span>
              <span className="tabular-nums">−{formatCurrency(soldeUtilise)}</span>
            </div>
          )}
          {remiseFidelite > 0 && (
            <div className="flex justify-between text-sm text-yellow-600 font-medium">
              <span className="flex items-center gap-1">
                <Gift className="w-3.5 h-3.5" />
                {avantage.label}
              </span>
              <span className="tabular-nums">−{formatCurrency(remiseFidelite)}</span>
            </div>
          )}
          {remise > 0 && (
            <div className="flex justify-between text-sm text-green-600 font-medium">
              <span>Code promo ({promoApplied.promo.code})</span>
              <span className="tabular-nums">−{formatCurrency(remise)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-gray-900 text-base pt-1">
            <span>Total</span>
            <span className="tabular-nums">{formatCurrency(total)}</span>
          </div>
          {courseAuLivreur > 0 && (
            <div className="bg-amber-50 rounded-xl px-3 py-2.5 text-sm text-amber-900 space-y-1">
              <p className="font-semibold">💡 Paiement en deux parties</p>
              <div className="flex justify-between">
                <span>📱 Par Mobile Money, au restaurant</span>
                <span className="tabular-nums font-semibold">{formatCurrency(montantMobileMoney)}</span>
              </div>
              <div className="flex justify-between">
                <span>💵 En espèces, au livreur</span>
                <span className="tabular-nums font-semibold">{formatCurrency(courseAuLivreur)}</span>
              </div>
              <p className="text-xs">Préparez l'appoint pour le livreur.</p>
            </div>
          )}
          {/* Estimation de livraison */}
          <div className="border-t border-gray-100 pt-2 flex items-center gap-1.5 text-xs text-gray-500">
            <span>⏱</span>
            <span>
              {type === 'retrait'
                ? `Prêt en ~${tempsPrep} min`
                : `Livraison estimée dans ~${tempsPrep + 15} min`}
            </span>
          </div>
        </div>

        {/* ── Bouton de confirmation ───────────────────── */}
        <button
          type="submit"
          disabled={envoi || paiementImpossible || (type === 'livraison' && (calculFraisEnCours || livraisonIndisponible || prixLivraisonInconnu))}
          className="w-full bg-brand-500 text-white font-bold py-4 rounded-xl text-base
                     hover:bg-brand-600 disabled:opacity-60 active:scale-[0.98]
                     transition-all shadow-lg flex items-center justify-center gap-2"
        >
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />}
          {envoi ? 'Enregistrement…' : `Confirmer — ${formatCurrency(total)}`}
        </button>
      </form>

      {/* ── Modal Mobile Money ───────────────────────────── */}
      {modalMM && paramsCommande && (
        <ModalMobileMoney
          operateur={operateur}
          montant={montantMobileMoney}
          courseAuLivreur={courseAuLivreur}
          numeroResto={numerosOperateur[operateur]}
          restaurantNom={restaurant?.nom ?? 'ce restaurant'}
          clientId={user?.id}
          onSuccess={(preuvePaiementUrl) => {
            setModalMM(false)
            soumettre({ ...paramsCommande, preuvePaiementUrl })
          }}
          onClose={() => setModalMM(false)}
        />
      )}
    </div>
  )
}
