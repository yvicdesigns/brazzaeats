import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Loader2, Plus, X, Search, Phone, MessageCircle, Gift, Cake, ChevronRight, Trash2, Minus, Check, Settings2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useMyRestaurant } from '@/hooks/useMyRestaurant'
import { COMPTOIR_CLIENT_ID } from '@/utils/constants'
import { formatCurrency } from '@/utils/formatCurrency'
import {
  getCarnet, getDetailFiche, enregistrerProgramme, creerFiche, modifierFiche, supprimerFiche,
  donnerRecompense, corrigerTampons,
} from '@/services/fideliteService'
import {
  GROUPES, statsParFiche, groupesDuClient, platsPreferes, depuisQuand, joursAvantAnniversaire,
  formatTel, lienWhatsApp, phraseCarte,
} from '@/utils/clients'

const champ = 'w-full h-12 rounded-xl border border-gray-200 px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-brand-400'
const RECOMPENSES_PROPOSEES = ['1 plat offert', '1 boisson offerte', '1 dessert offert', '-50 % sur la commande']
const TRIS = {
  recent:   { label: 'Dernière visite', fn: (a, b) => (b.derniere ?? b.created_at).localeCompare(a.derniere ?? a.created_at) },
  depense:  { label: 'Plus dépensé',    fn: (a, b) => b.totalDepense - a.totalDepense },
  commandes:{ label: 'Plus de commandes', fn: (a, b) => b.nbCommandes - a.nbCommandes },
}

const nomAffiche = (c) => c.nom || formatTel(c.telephone) || 'Client'
const dateFR = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

// ── Fenêtre (feuille du bas sur téléphone) ───────────────────
function Fenetre({ titre, onFermer, children, large = false }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={titre}>
      <button className="absolute inset-0 bg-gray-900/40" aria-label="Fermer" onClick={onFermer} />
      <div className={`relative bg-white w-full ${large ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] flex flex-col gap-4`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-gray-900 truncate">{titre}</h2>
          <button onClick={onFermer} aria-label="Fermer" className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center hover:bg-gray-50 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Carte à tampons ──────────────────────────────────────────
function Tampons({ tampons, requises, petit = false }) {
  const taille = petit ? 'w-5 h-5' : 'w-8 h-8'
  return (
    <div className="flex flex-wrap gap-1.5" aria-label={`${tampons} sur ${requises}`}>
      {Array.from({ length: requises }, (_, i) => (
        <span key={i}
              className={`${taille} rounded-full flex items-center justify-center border-2 ${i < tampons ? 'bg-brand-500 border-brand-500 text-white' : 'border-gray-200 bg-white'}`}>
          {i < tampons && <Check className={petit ? 'w-3 h-3' : 'w-4 h-4'} strokeWidth={3} />}
        </span>
      ))}
    </div>
  )
}

// ── Réglage de la carte de fidélité ──────────────────────────
function ReglageFidelite({ programme, onEnregistrer, onFermer }) {
  const [actif, setActif] = useState(programme?.actif ?? true)
  const [requises, setRequises] = useState(programme?.commandes_requises ?? 10)
  const [recompense, setRecompense] = useState(programme?.recompense ?? '1 plat offert')
  const [montantMin, setMontantMin] = useState(programme?.montant_min ? String(programme.montant_min) : '')
  const [envoi, setEnvoi] = useState(false)

  async function valider(e) {
    e.preventDefault()
    if (!recompense.trim()) { toast.error('Écrivez la récompense'); return }
    setEnvoi(true)
    await onEnregistrer({
      actif, commandes_requises: requises, recompense: recompense.trim().slice(0, 80),
      montant_min: Math.max(0, parseInt(String(montantMin).replace(/\D/g, ''), 10) || 0),
    })
    setEnvoi(false)
  }

  return (
    <Fenetre titre="Carte de fidélité" onFermer={onFermer}>
      <form onSubmit={valider} className="flex flex-col gap-4" noValidate>
        <p className="text-sm font-semibold text-gray-500">
          Chaque commande donne un tampon à votre client. Quand sa carte est pleine, il gagne sa récompense.
          Ça compte tout seul, dans l'app comme au comptoir (avec son numéro).
        </p>

        <label className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 h-14">
          <span className="text-[15px] font-bold text-gray-900">Carte activée</span>
          <input type="checkbox" checked={actif} onChange={e => setActif(e.target.checked)} className="w-6 h-6 accent-brand-500" />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Nombre de commandes pour gagner</span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setRequises(n => Math.max(2, n - 1))} aria-label="Moins"
                    className="w-12 h-12 rounded-xl border border-gray-200 flex items-center justify-center"><Minus className="w-5 h-5" /></button>
            <span className="w-14 text-center text-2xl font-extrabold tabular-nums">{requises}</span>
            <button type="button" onClick={() => setRequises(n => Math.min(50, n + 1))} aria-label="Plus"
                    className="w-12 h-12 rounded-xl border border-gray-200 flex items-center justify-center"><Plus className="w-5 h-5" /></button>
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Récompense</span>
          <input className={champ} value={recompense} onChange={e => setRecompense(e.target.value)} maxLength={80} placeholder="Ex. 1 plat offert" />
          <span className="flex flex-wrap gap-2 mt-1">
            {RECOMPENSES_PROPOSEES.map(r => (
              <button key={r} type="button" onClick={() => setRecompense(r)}
                      className={`h-8 px-3 rounded-full text-[13px] font-bold border ${recompense === r ? 'border-brand-500 text-brand-600 bg-brand-50' : 'border-gray-200 text-gray-600'}`}>
                {r}
              </button>
            ))}
          </span>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Montant minimum d'une commande (facultatif)</span>
          <input className={champ} inputMode="numeric" value={montantMin} onChange={e => setMontantMin(e.target.value)} placeholder="Ex. 3000 FCFA — vide = toutes les commandes" />
        </label>

        <div className="rounded-2xl bg-gray-50 p-4 flex flex-col gap-2">
          <span className="text-[13px] font-bold text-gray-500">Ce que voit le client</span>
          <span className="text-[15px] font-extrabold text-gray-900">{requises} commandes = {recompense || '…'}</span>
          <Tampons tampons={Math.min(3, requises)} requises={requises} petit />
        </div>

        <button type="submit" disabled={envoi}
                className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />} Enregistrer
        </button>
      </form>
    </Fenetre>
  )
}

// ── Ajouter un client ────────────────────────────────────────
function NouveauClient({ onEnregistrer, onFermer }) {
  const [f, setF] = useState({ nom: '', telephone: '', anniversaire: '', notes: '' })
  const [envoi, setEnvoi] = useState(false)
  const maj = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }))

  async function valider(e) {
    e.preventDefault()
    if (!f.nom.trim() && !f.telephone.trim()) { toast.error('Indiquez au moins un nom ou un numéro'); return }
    setEnvoi(true)
    await onEnregistrer(f)
    setEnvoi(false)
  }

  return (
    <Fenetre titre="Nouveau client" onFermer={onFermer}>
      <form onSubmit={valider} className="flex flex-col gap-3.5" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Nom</span>
          <input className={champ} value={f.nom} onChange={maj('nom')} placeholder="Ex. Maman Ange" autoFocus />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Téléphone</span>
          <input className={champ} type="tel" inputMode="tel" value={f.telephone} onChange={maj('telephone')} placeholder="06 000 00 00" />
          <span className="text-[12px] font-semibold text-gray-400">Avec son numéro, ses achats au comptoir et dans l'app vont sur la même carte.</span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Anniversaire (facultatif)</span>
          <input className={champ} type="date" value={f.anniversaire} onChange={maj('anniversaire')} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Notes (facultatif)</span>
          <textarea className={`${champ} h-20 py-2`} value={f.notes} onChange={maj('notes')} placeholder="Ex. sans piment, allergique aux arachides" />
        </label>
        <button type="submit" disabled={envoi}
                className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />} Ajouter
        </button>
      </form>
    </Fenetre>
  )
}

// ── Fiche client ─────────────────────────────────────────────
function FicheClient({ client, programme, restaurantNom, onChange, onFermer }) {
  const [detail, setDetail] = useState(null)
  const [edition, setEdition] = useState(false)
  const [f, setF] = useState({ nom: client.nom ?? '', telephone: formatTel(client.telephone), anniversaire: client.anniversaire ?? '' })
  const [notes, setNotes] = useState(client.notes ?? '')
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(async () => {
    const { data, error } = await getDetailFiche(client)
    if (error) { toast.error('Impossible de charger la fiche'); setDetail({ commandes: [], mouvements: [] }); return }
    setDetail(data)
  }, [client])
  useEffect(() => { charger() }, [charger])

  const nom = nomAffiche(client)
  const prenom = (client.nom || '').split(' ')[0]
  const plats = useMemo(() => platsPreferes(detail?.commandes ?? []), [detail])
  const jAnniv = joursAvantAnniversaire(client.anniversaire)

  const messages = [
    client.recompenses_dispo > 0 && programme && { label: 'Récompense', texte: `Bonjour ${prenom}, bonne nouvelle : votre carte de fidélité chez ${restaurantNom} est pleine ! Vous avez gagné : ${programme.recompense}. À très bientôt !` },
    jAnniv !== null && jAnniv <= 7 && { label: 'Anniversaire', texte: `Joyeux anniversaire ${prenom} ! Toute l'équipe de ${restaurantNom} vous souhaite une belle journée. Passez nous voir, une surprise vous attend.` },
    { label: 'Vous nous manquez', texte: `Bonjour ${prenom}, ça fait un moment ! Toute l'équipe de ${restaurantNom} serait ravie de vous revoir. Commandez sur Zandofood : zandofood.com` },
    { label: 'Message libre', texte: `Bonjour ${prenom}, ` },
  ].filter(Boolean)

  async function enregistrer(champs, succes) {
    setEnvoi(true)
    const { error } = await modifierFiche(client.id, champs)
    setEnvoi(false)
    if (error) { toast.error(error); return false }
    toast.success(succes)
    onChange()
    return true
  }

  async function action(fn, succes) {
    setEnvoi(true)
    const { error } = await fn()
    setEnvoi(false)
    if (error) { toast.error(error); return }
    toast.success(succes)
    onChange(); charger()
  }

  async function supprimer() {
    if (!window.confirm(`Retirer ${nom} de vos clients ? Sa carte de fidélité sera perdue. Ses commandes restent dans l'historique.`)) return
    const { error } = await supprimerFiche(client.id)
    if (error) { toast.error(error); return }
    toast.success('Client retiré')
    onChange(); onFermer()
  }

  return (
    <Fenetre titre={nom} onFermer={onFermer} large>
      {/* Coordonnées */}
      {edition ? (
        <form className="flex flex-col gap-3 rounded-2xl border border-gray-200 p-4"
              onSubmit={async e => { e.preventDefault(); if (await enregistrer(f, 'Fiche modifiée')) setEdition(false) }}>
          <input className={champ} value={f.nom} onChange={e => setF(x => ({ ...x, nom: e.target.value }))} placeholder="Nom" />
          <input className={champ} type="tel" value={f.telephone} onChange={e => setF(x => ({ ...x, telephone: e.target.value }))} placeholder="Téléphone" />
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-bold text-gray-500">Anniversaire</span>
            <input className={champ} type="date" value={f.anniversaire ?? ''} onChange={e => setF(x => ({ ...x, anniversaire: e.target.value }))} />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEdition(false)} className="flex-1 h-11 rounded-xl border border-gray-200 font-bold text-sm">Annuler</button>
            <button type="submit" disabled={envoi} className="flex-1 h-11 rounded-xl bg-gray-900 text-white font-extrabold text-sm disabled:opacity-60">Enregistrer</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-gray-500">
            {client.telephone && <span>{formatTel(client.telephone)}</span>}
            {client.client_id && <span className="text-brand-600">Client Zandofood</span>}
            {client.anniversaire && (
              <span className="flex items-center gap-1"><Cake className="w-4 h-4" />
                {new Date(client.anniversaire).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
                {jAnniv === 0 ? " — c'est aujourd'hui !" : jAnniv <= 7 ? ` — dans ${jAnniv} j` : ''}
              </span>
            )}
            <button onClick={() => setEdition(true)} className="text-gray-900 font-bold underline underline-offset-2">Modifier</button>
          </div>
          {client.telephone && (
            <div className="grid grid-cols-2 gap-2">
              <a href={`tel:+242${client.telephone}`} className="h-11 rounded-xl border border-gray-200 font-bold text-sm flex items-center justify-center gap-2">
                <Phone className="w-4 h-4" /> Appeler
              </a>
              <a href={lienWhatsApp(client.telephone)} target="_blank" rel="noreferrer"
                 className="h-11 rounded-xl border border-gray-200 font-bold text-sm flex items-center justify-center gap-2">
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            </div>
          )}
        </div>
      )}

      {/* Chiffres */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ['Commandes', client.nbCommandes],
          ['Dépensé', formatCurrency(client.totalDepense)],
          ['Panier moyen', client.panierMoyen ? formatCurrency(client.panierMoyen) : '—'],
          ['Dernière visite', depuisQuand(client.derniere)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-gray-50 px-3 py-3">
            <p className="text-[12px] font-bold text-gray-500">{l}</p>
            <p className="text-[16px] font-extrabold text-gray-900 tabular-nums mt-0.5">{v}</p>
          </div>
        ))}
      </div>
      <p className="text-[13px] font-semibold text-gray-400 -mt-2">
        Client depuis le {dateFR(client.premiere ?? client.created_at)}
      </p>

      {/* Carte de fidélité */}
      {programme?.actif && (
        <section className="rounded-2xl border border-gray-200 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-extrabold text-gray-900">Carte de fidélité</h3>
            <span className="text-sm font-bold text-gray-500 tabular-nums">{client.tampons} / {programme.commandes_requises}</span>
          </div>
          <Tampons tampons={client.tampons} requises={programme.commandes_requises} />
          <p className="text-sm font-semibold text-gray-500">{phraseCarte(client.tampons, programme.commandes_requises, programme.recompense)}</p>

          {client.recompenses_dispo > 0 && (
            <button disabled={envoi} onClick={() => action(() => donnerRecompense(client.id), 'Récompense donnée')}
                    className="h-12 rounded-xl bg-brand-500 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
              <Gift className="w-5 h-5" />
              Donner la récompense{client.recompenses_dispo > 1 ? ` (${client.recompenses_dispo} à donner)` : ''} : {programme.recompense}
            </button>
          )}
          <div className="flex items-center gap-2 text-[13px] font-bold text-gray-500">
            <span>Corriger :</span>
            <button disabled={envoi || client.tampons === 0}
                    onClick={() => { const n = window.prompt('Pourquoi retirer un tampon ?', 'Erreur'); if (n !== null) action(() => corrigerTampons(client.id, -1, n), 'Tampon retiré') }}
                    className="h-8 px-3 rounded-full border border-gray-200 disabled:opacity-40">- 1 tampon</button>
            <button disabled={envoi}
                    onClick={() => { const n = window.prompt('Pourquoi ajouter un tampon ?', 'Achat oublié'); if (n !== null) action(() => corrigerTampons(client.id, 1, n), 'Tampon ajouté') }}
                    className="h-8 px-3 rounded-full border border-gray-200 disabled:opacity-40">+ 1 tampon</button>
          </div>
          {client.recompenses_donnees > 0 && (
            <p className="text-[13px] font-semibold text-gray-400">{client.recompenses_donnees} récompense{client.recompenses_donnees > 1 ? 's' : ''} déjà donnée{client.recompenses_donnees > 1 ? 's' : ''}</p>
          )}
        </section>
      )}

      {/* Message WhatsApp prêt à envoyer */}
      {client.telephone && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-extrabold text-gray-900">Envoyer un message</h3>
          <div className="flex flex-wrap gap-2">
            {messages.map(m => (
              <a key={m.label} href={lienWhatsApp(client.telephone, m.texte)} target="_blank" rel="noreferrer"
                 className="h-9 px-3.5 rounded-full border border-gray-200 text-[13px] font-bold text-gray-700 flex items-center gap-1.5 hover:border-brand-400">
                <MessageCircle className="w-4 h-4 text-brand-500" /> {m.label}
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Plats préférés */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-extrabold text-gray-900">Ses plats préférés</h3>
        {!detail ? <Loader2 className="w-5 h-5 text-gray-300 animate-spin" />
          : plats.length === 0 ? <p className="text-sm font-semibold text-gray-400">Pas encore de commande.</p>
          : (
            <ol className="flex flex-col gap-1.5">
              {plats.map((p, i) => (
                <li key={p.nom} className="flex items-center gap-3 text-[15px]">
                  <span className="w-6 h-6 rounded-full bg-gray-100 text-[12px] font-extrabold flex items-center justify-center">{i + 1}</span>
                  <span className="flex-1 font-bold text-gray-800 truncate">{p.nom}</span>
                  <span className="text-sm font-semibold text-gray-500">× {p.quantite}</span>
                </li>
              ))}
            </ol>
          )}
      </section>

      {/* Notes */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-extrabold text-gray-900">Notes</h3>
        <textarea className={`${champ} h-24 py-2`} value={notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Ex. client VIP, sans piment, allergique aux arachides… (vous seul voyez ces notes)" />
        {notes !== (client.notes ?? '') && (
          <button disabled={envoi} onClick={() => enregistrer({ notes }, 'Notes enregistrées')}
                  className="h-11 rounded-xl bg-gray-900 text-white font-extrabold text-sm disabled:opacity-60 self-start px-5">
            Enregistrer les notes
          </button>
        )}
      </section>

      {/* Historique */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-extrabold text-gray-900">Ses commandes</h3>
        {!detail ? <Loader2 className="w-5 h-5 text-gray-300 animate-spin" />
          : detail.commandes.length === 0 ? <p className="text-sm font-semibold text-gray-400">Aucune commande pour l'instant.</p>
          : (
            <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
              {detail.commandes.slice(0, 30).map(c => (
                <li key={c.id} className="px-4 py-3 flex items-center gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-gray-900">
                      {dateFR(c.created_at)}{c.client_id === COMPTOIR_CLIENT_ID ? ' · comptoir' : ''}
                    </span>
                    <span className="block text-[13px] font-semibold text-gray-500 truncate">
                      {(c.order_items ?? []).map(l => `${l.quantite}× ${l.menu_item?.nom ?? 'Plat'}`).join(', ')}
                    </span>
                  </span>
                  <span className="text-sm font-extrabold text-gray-900 tabular-nums">{formatCurrency(c.montant_total)}</span>
                </li>
              ))}
            </ul>
          )}
      </section>

      <button onClick={supprimer}
              className="h-11 rounded-xl text-terracotta-700 font-bold text-sm flex items-center justify-center gap-2 hover:bg-terracotta-50">
        <Trash2 className="w-4 h-4" /> Retirer ce client
      </button>
    </Fenetre>
  )
}

// ── Ligne de la liste ────────────────────────────────────────
function LigneClient({ c, programme, onOuvrir }) {
  return (
    <li>
      <button onClick={onOuvrir} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50">
        <span className="w-10 h-10 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center text-sm font-extrabold shrink-0">
          {nomAffiche(c)[0]?.toUpperCase()}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="text-[15px] font-bold text-gray-900 truncate">{nomAffiche(c)}</span>
            {c.recompenses_dispo > 0 && <Gift className="w-4 h-4 text-brand-500 shrink-0" aria-label="Récompense à donner" />}
            {c.groupes.includes('anniversaire') && <Cake className="w-4 h-4 text-amber-500 shrink-0" aria-label="Anniversaire bientôt" />}
          </span>
          <span className="block text-[13px] font-semibold text-gray-500 truncate">
            {c.nbCommandes} commande{c.nbCommandes > 1 ? 's' : ''} · {c.derniere ? depuisQuand(c.derniere) : 'pas encore venu'}
          </span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-[15px] font-extrabold text-gray-900 tabular-nums">{formatCurrency(c.totalDepense)}</span>
          {programme?.actif && (
            <span className="block text-[12px] font-bold text-gray-400 tabular-nums">carte {c.tampons}/{programme.commandes_requises}</span>
          )}
        </span>
        <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
      </button>
    </li>
  )
}

// ══════════════════════════════════════════════════════════
// Page Clients — le carnet du restaurant et sa carte de fidélité
// ══════════════════════════════════════════════════════════
export default function Clients() {
  const { restaurant, loading: loadingResto } = useMyRestaurant()
  const [donnees, setDonnees] = useState(null)
  const [groupe, setGroupe] = useState('tous')
  const [tri, setTri] = useState('recent')
  const [recherche, setRecherche] = useState('')
  const [ouvert, setOuvert] = useState(null)      // id de la fiche ouverte
  const [reglage, setReglage] = useState(false)
  const [nouveau, setNouveau] = useState(false)

  const charger = useCallback(async () => {
    if (!restaurant?.id) return
    const { data, error } = await getCarnet(restaurant.id)
    if (error) { toast.error('Impossible de charger les clients'); setDonnees({ fiches: [], commandes: [], programme: null }); return }
    setDonnees(data)
  }, [restaurant?.id])
  useEffect(() => { charger() }, [charger])

  const clients = useMemo(() => {
    if (!donnees) return []
    const maintenant = new Date()
    return statsParFiche(donnees.fiches, donnees.commandes).map(c => ({ ...c, groupes: groupesDuClient(c, maintenant) }))
  }, [donnees])

  const compteParGroupe = useMemo(() => {
    const n = { tous: clients.length }
    for (const c of clients) for (const g of c.groupes) n[g] = (n[g] ?? 0) + 1
    return n
  }, [clients])

  const affiches = useMemo(() => {
    const q = recherche.trim().toLowerCase()
    const qTel = q.replace(/\D/g, '')
    return clients
      .filter(c => groupe === 'tous' || c.groupes.includes(groupe))
      .filter(c => !q || c.nom.toLowerCase().includes(q) || (qTel && (c.telephone ?? '').includes(qTel)))
      .sort(TRIS[tri].fn)
  }, [clients, groupe, recherche, tri])

  const programme = donnees?.programme
  const clientOuvert = ouvert && clients.find(c => c.id === ouvert)

  async function enregistrerReglage(champs) {
    const { error } = await enregistrerProgramme(restaurant.id, champs)
    if (error) { toast.error(error); return }
    toast.success(champs.actif ? 'Carte de fidélité enregistrée' : 'Carte de fidélité désactivée')
    setReglage(false); charger()
  }

  async function ajouterClient(champs) {
    const { data, error } = await creerFiche(restaurant.id, champs)
    if (error) { toast.error(error); return }
    toast.success('Client ajouté')
    setNouveau(false)
    await charger()
    setOuvert(data.id)
  }

  const chargement = loadingResto || !donnees

  return (
    <div className="min-h-screen bg-white pb-28 lg:pb-10">
      <header className="max-w-3xl mx-auto px-5 lg:px-8 pt-12 md:pt-8 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Clients</h1>
            <p className="text-sm font-semibold text-gray-500 mt-0.5">Vos clients, leurs habitudes et leur carte de fidélité.</p>
          </div>
          <button onClick={() => setNouveau(true)}
                  className="h-10 px-4 rounded-full bg-gray-900 text-white text-sm font-extrabold flex items-center gap-1.5 shrink-0">
            <Plus className="w-4 h-4" /> Ajouter
          </button>
        </div>

        {/* Carte de fidélité */}
        {!chargement && (programme?.actif ? (
          <button onClick={() => setReglage(true)}
                  className="w-full rounded-2xl border border-gray-200 p-4 flex items-center gap-3 text-left hover:border-gray-300">
            <span className="w-11 h-11 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0"><Gift className="w-5 h-5" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-extrabold text-gray-900">{programme.commandes_requises} commandes = {programme.recompense}</span>
              <span className="block text-[13px] font-semibold text-gray-500">
                Carte de fidélité active
                {compteParGroupe.recompense ? ` · ${compteParGroupe.recompense} récompense${compteParGroupe.recompense > 1 ? 's' : ''} à donner` : ''}
              </span>
            </span>
            <Settings2 className="w-5 h-5 text-gray-400 shrink-0" />
          </button>
        ) : (
          <div className="rounded-2xl bg-gray-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="flex-1">
              <span className="block text-[15px] font-extrabold text-gray-900">Faites revenir vos clients</span>
              <span className="block text-sm font-semibold text-gray-500">
                Activez votre carte de fidélité : par exemple, 10 commandes = 1 plat offert. Tout se compte tout seul.
              </span>
            </span>
            <button onClick={() => setReglage(true)} className="h-11 px-5 rounded-xl bg-brand-500 text-white font-extrabold text-sm shrink-0">
              Activer la carte
            </button>
          </div>
        ))}
      </header>

      <main className="max-w-3xl mx-auto px-5 lg:px-8 pt-5 flex flex-col gap-4">
        {chargement ? (
          <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-brand-500 animate-spin" /></div>
        ) : (
          <>
            {/* Groupes */}
            <div className="flex gap-2 overflow-x-auto -mx-5 px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {Object.entries(GROUPES).map(([id, { label }]) => {
                const n = compteParGroupe[id] ?? 0
                if (id !== 'tous' && n === 0) return null
                const actif = groupe === id
                return (
                  <button key={id} onClick={() => setGroupe(id)}
                          className={`h-9 px-3.5 rounded-full text-[13px] font-bold whitespace-nowrap border ${actif ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-200 text-gray-600'}`}>
                    {label} <span className={actif ? 'text-white/70' : 'text-gray-400'}>{n}</span>
                  </button>
                )
              })}
            </div>

            {/* Recherche + tri */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input type="search" value={recherche} onChange={e => setRecherche(e.target.value)}
                       placeholder="Nom ou téléphone…" className={`${champ} pl-9 h-11`} />
              </div>
              <select value={tri} onChange={e => setTri(e.target.value)} aria-label="Trier"
                      className="h-11 rounded-xl border border-gray-200 px-2 text-sm font-bold text-gray-700 bg-white">
                {Object.entries(TRIS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>

            {groupe === 'perdus' && affiches.length > 0 && (
              <p className="text-sm font-semibold text-gray-500">
                Ces clients ne sont pas revenus depuis plus d'un mois. Ouvrez leur fiche pour leur envoyer « Vous nous manquez » sur WhatsApp.
              </p>
            )}

            {affiches.length === 0 ? (
              <div className="text-center py-14 px-6 flex flex-col items-center gap-2">
                <p className="text-base font-extrabold text-gray-900">
                  {clients.length === 0 ? 'Pas encore de client' : 'Aucun client trouvé'}
                </p>
                <p className="text-sm font-semibold text-gray-500 max-w-sm">
                  {clients.length === 0
                    ? "Vos clients de l'app apparaissent ici après leur première commande livrée. Vous pouvez aussi ajouter vos clients du comptoir."
                    : 'Essayez un autre nom ou un autre groupe.'}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
                {affiches.map(c => <LigneClient key={c.id} c={c} programme={programme} onOuvrir={() => setOuvert(c.id)} />)}
              </ul>
            )}
          </>
        )}
      </main>

      {reglage && <ReglageFidelite programme={programme} onEnregistrer={enregistrerReglage} onFermer={() => setReglage(false)} />}
      {nouveau && <NouveauClient onEnregistrer={ajouterClient} onFermer={() => setNouveau(false)} />}
      {clientOuvert && (
        <FicheClient key={clientOuvert.id} client={clientOuvert} programme={programme} restaurantNom={restaurant?.nom ?? ''}
                     onChange={charger} onFermer={() => setOuvert(null)} />
      )}
    </div>
  )
}
