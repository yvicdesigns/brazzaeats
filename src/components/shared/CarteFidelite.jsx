import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Gift, Check } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { getProgrammePublic, getMesCartes } from '@/services/fideliteService'
import { phraseCarte } from '@/utils/clients'
import { formatCurrency } from '@/utils/formatCurrency'

function Tampons({ tampons, requises }) {
  return (
    <div className="flex flex-wrap gap-1" aria-label={`${tampons} sur ${requises}`}>
      {Array.from({ length: requises }, (_, i) => (
        <span key={i}
              className={`w-5 h-5 rounded-full flex items-center justify-center border-2 ${i < tampons ? 'bg-brand-500 border-brand-500 text-white' : 'border-gray-200 bg-white'}`}>
          {i < tampons && <Check className="w-3 h-3" strokeWidth={3} />}
        </span>
      ))}
    </div>
  )
}

/** Sur la page d'un restaurant : sa carte de fidélité, et la progression du client connecté. */
export function CarteFideliteRestaurant({ restaurantId }) {
  const { user } = useAuth()
  const [programme, setProgramme] = useState(null)
  const [carte, setCarte] = useState(null)

  useEffect(() => {
    if (!restaurantId) return
    let annule = false
    getProgrammePublic(restaurantId).then(({ data }) => { if (!annule) setProgramme(data) })
    if (user) {
      getMesCartes().then(({ data }) => {
        if (!annule) setCarte((data ?? []).find(c => c.restaurant_id === restaurantId) ?? null)
      })
    }
    return () => { annule = true }
  }, [restaurantId, user])

  if (!programme) return null
  const tampons = carte?.tampons ?? 0

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
          <Gift className="w-5 h-5" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-extrabold text-gray-900">Carte de fidélité</span>
          <span className="block text-[13px] font-semibold text-gray-500">
            {programme.commandes_requises} commandes = {programme.recompense}
            {programme.montant_min > 0 ? ` · dès ${formatCurrency(programme.montant_min)}` : ''}
          </span>
        </span>
      </div>
      {carte?.recompenses_dispo > 0 ? (
        <p className="text-sm font-extrabold text-brand-600">
          🎁 Vous avez gagné : {programme.recompense} ! Dites-le au restaurant lors de votre prochaine commande.
        </p>
      ) : user ? (
        <>
          <Tampons tampons={tampons} requises={programme.commandes_requises} />
          <p className="text-[13px] font-semibold text-gray-500">{phraseCarte(tampons, programme.commandes_requises, programme.recompense)}</p>
        </>
      ) : (
        <p className="text-[13px] font-semibold text-gray-500">Connectez-vous : chaque commande livrée vous donne un tampon.</p>
      )}
    </div>
  )
}

/** Dans le profil : toutes les cartes du client. */
export function MesCartesFidelite() {
  const [cartes, setCartes] = useState(null)

  useEffect(() => {
    let annule = false
    getMesCartes().then(({ data }) => { if (!annule) setCartes(data ?? []) })
    return () => { annule = true }
  }, [])

  if (!cartes?.length) return null

  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-[13px] font-bold text-gray-700 px-1">Mes cartes chez les restaurants</p>
      {cartes.map(c => (
        <Link key={c.restaurant_id} to={`/restaurant/${c.restaurant_id}`}
              className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-col gap-2">
          <span className="flex items-center gap-3">
            {c.restaurant_logo
              ? <img src={c.restaurant_logo} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
              : <span className="w-9 h-9 rounded-full bg-gray-100 shrink-0" />}
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-extrabold text-gray-900 truncate">{c.restaurant_nom}</span>
              <span className="block text-[13px] font-semibold text-gray-500">
                {c.recompenses_dispo > 0
                  ? `🎁 Récompense à récupérer : ${c.recompense}`
                  : phraseCarte(c.tampons, c.commandes_requises, c.recompense)}
              </span>
            </span>
            <span className="text-sm font-extrabold text-gray-900 tabular-nums">{c.tampons}/{c.commandes_requises}</span>
          </span>
          <Tampons tampons={c.tampons} requises={c.commandes_requises} />
        </Link>
      ))}
    </div>
  )
}
