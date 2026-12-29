import { useState, useEffect } from 'react'
import { X, Loader2, Banknote, Smartphone, ChefHat, Check, CloudOff, AlertTriangle, RotateCcw, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatCurrency } from '@/utils/formatCurrency'
import { monnaieARendre, montantsRapides, numeroTicket, prixArticle, especesAttendues } from '@/utils/caisse'

export const champ = 'w-full h-12 rounded-xl border border-gray-200 px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white'
export const entier = (v) => Math.max(0, parseInt(String(v ?? '').replace(/\D/g, ''), 10) || 0)
const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

// ── Fenêtre : feuille du bas sur téléphone, boîte centrée sur tablette ──
export function Fenetre({ titre, onFermer, children, large = false }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={titre}>
      <button className="absolute inset-0 bg-gray-900/40" aria-label="Fermer" onClick={onFermer} />
      <div className={`relative bg-white w-full ${large ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4`}>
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

function BoutonPrincipal({ children, disabled, onClick, type = 'button', couleur = 'bg-gray-900' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
            className={`h-14 rounded-2xl ${couleur} text-white text-[16px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-transform`}>
      {children}
    </button>
  )
}

// ── Ouverture de la caisse ───────────────────────────────────
export function EcranOuverture({ onOuvrir, horsLigne }) {
  const [fond, setFond] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function valider(e) {
    e.preventDefault()
    setEnvoi(true)
    await onOuvrir(entier(fond))
    setEnvoi(false)
  }

  return (
    <div className="min-h-[70dvh] flex items-center justify-center px-5 py-10">
      <form onSubmit={valider} className="w-full max-w-sm flex flex-col gap-5">
        <div className="text-center flex flex-col items-center gap-2">
          <span className="w-16 h-16 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center"><Banknote className="w-8 h-8" /></span>
          <h1 className="text-2xl font-extrabold text-gray-900">Ouvrir la caisse</h1>
          <p className="text-sm font-semibold text-gray-500">
            Comptez l'argent dans le tiroir avant la première vente : c'est votre fond de départ.
          </p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Fond de départ (espèces dans le tiroir)</span>
          <input className={`${champ} h-14 text-xl font-extrabold text-center`} inputMode="numeric" value={fond}
                 onChange={e => setFond(e.target.value)} placeholder="0 FCFA" autoFocus />
        </label>
        {horsLigne && (
          <p className="text-sm font-bold text-terracotta-700 flex items-center gap-2"><CloudOff className="w-4 h-4" /> Pas de connexion : il en faut une pour ouvrir la caisse.</p>
        )}
        <BoutonPrincipal type="submit" disabled={envoi || horsLigne} couleur="bg-brand-500">
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />} Ouvrir la caisse
        </BoutonPrincipal>
      </form>
    </div>
  )
}

// ── Choix de la taille d'un plat ─────────────────────────────
export function ChoixTaille({ item, onChoisir, onFermer }) {
  return (
    <Fenetre titre={item.nom} onFermer={onFermer}>
      <div className="grid grid-cols-2 gap-2.5">
        {item.variantes.map(v => (
          <button key={v.nom} onClick={() => onChoisir(v.nom)}
                  className="h-20 rounded-2xl border-2 border-gray-200 hover:border-brand-400 active:bg-brand-50 flex flex-col items-center justify-center gap-0.5">
            <span className="text-[16px] font-extrabold text-gray-900">{v.nom}</span>
            <span className="text-sm font-bold text-gray-500">{formatCurrency(prixArticle(item, v.nom))}</span>
          </button>
        ))}
      </div>
    </Fenetre>
  )
}

// ── Remise ───────────────────────────────────────────────────
export function FenetreRemise({ remise, sousTotal, onValider, onFermer }) {
  const [type, setType] = useState(remise?.type ?? 'montant')
  const [valeur, setValeur] = useState(remise?.valeur ? String(remise.valeur) : '')
  return (
    <Fenetre titre="Remise sur le ticket" onFermer={onFermer}>
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-gray-100">
        {[['montant', 'En FCFA'], ['pourcent', 'En %']].map(([id, label]) => (
          <button key={id} onClick={() => setType(id)}
                  className={`h-11 rounded-xl text-sm font-extrabold ${type === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>{label}</button>
        ))}
      </div>
      <input className={`${champ} h-14 text-xl font-extrabold text-center`} inputMode="numeric" autoFocus
             value={valeur} onChange={e => setValeur(e.target.value)} placeholder={type === 'pourcent' ? '10 %' : '500 FCFA'} />
      {type === 'pourcent' && (
        <div className="flex gap-2">
          {[5, 10, 15, 20].map(p => (
            <button key={p} onClick={() => setValeur(String(p))} className="flex-1 h-10 rounded-xl border border-gray-200 text-sm font-bold">{p} %</button>
          ))}
        </div>
      )}
      <p className="text-sm font-semibold text-gray-500">Ticket avant remise : {formatCurrency(sousTotal)}</p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => onValider(null)} className="h-12 rounded-xl border border-gray-200 font-bold">Pas de remise</button>
        <button onClick={() => onValider(entier(valeur) > 0 ? { type, valeur: entier(valeur) } : null)}
                className="h-12 rounded-xl bg-gray-900 text-white font-extrabold">Appliquer</button>
      </div>
    </Fenetre>
  )
}

// ── Encaissement ─────────────────────────────────────────────
export function FenetreEncaissement({ total, onValider, onFermer }) {
  const [mode, setMode] = useState('cash')
  const [recu, setRecu] = useState('')
  const [cuisine, setCuisine] = useState(() => localStorage.getItem('zf-caisse-cuisine') !== 'non')
  const [envoi, setEnvoi] = useState(false)

  const recuNum = entier(recu)
  const rendu = mode === 'cash' && recu !== '' ? monnaieARendre(total, recuNum) : null
  const insuffisant = mode === 'cash' && recu !== '' && rendu === null

  async function valider() {
    if (insuffisant) { toast.error("Le client n'a pas donné assez"); return }
    localStorage.setItem('zf-caisse-cuisine', cuisine ? 'oui' : 'non')
    setEnvoi(true)
    await onValider({ mode, especesRecues: mode === 'cash' ? (recu === '' ? total : recuNum) : null, envoyerCuisine: cuisine })
    setEnvoi(false)
  }

  return (
    <Fenetre titre="Encaisser" onFermer={onFermer}>
      <div className="text-center">
        <p className="text-sm font-bold text-gray-500">À payer</p>
        <p className="text-4xl font-extrabold text-gray-900 tabular-nums tracking-tight">{formatCurrency(total)}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {[['cash', 'Espèces', Banknote], ['mobile_money', 'Mobile Money', Smartphone]].map(([id, label, Icone]) => (
          <button key={id} onClick={() => setMode(id)}
                  className={`h-16 rounded-2xl border-2 flex items-center justify-center gap-2 text-[15px] font-extrabold
                              ${mode === id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600'}`}>
            <Icone className="w-5 h-5" /> {label}
          </button>
        ))}
      </div>

      {mode === 'cash' ? (
        <div className="flex flex-col gap-2.5">
          <span className="text-sm font-bold text-gray-700">Espèces reçues</span>
          <div className="grid grid-cols-4 gap-2">
            {montantsRapides(total).map(m => (
              <button key={m} onClick={() => setRecu(String(m))}
                      className={`h-12 rounded-xl border text-[13px] font-extrabold tabular-nums ${recuNum === m ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-800'}`}>
                {m === total ? 'Juste' : new Intl.NumberFormat('fr-FR').format(m)}
              </button>
            ))}
          </div>
          <input className={`${champ} h-14 text-xl font-extrabold text-center`} inputMode="numeric"
                 value={recu} onChange={e => setRecu(e.target.value)} placeholder="Autre montant" />
          <div className={`rounded-2xl px-4 py-3 flex items-center justify-between ${insuffisant ? 'bg-terracotta-50' : 'bg-gray-50'}`}>
            <span className="text-[15px] font-bold text-gray-700">{insuffisant ? 'Il manque' : 'Monnaie à rendre'}</span>
            <span className={`text-2xl font-extrabold tabular-nums ${insuffisant ? 'text-terracotta-700' : 'text-gray-900'}`}>
              {insuffisant ? formatCurrency(total - recuNum) : formatCurrency(rendu ?? 0)}
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm font-semibold text-gray-500 rounded-2xl bg-gray-50 p-4">
          Vérifiez sur votre téléphone que le paiement de {formatCurrency(total)} est bien arrivé avant de valider.
        </p>
      )}

      <label className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 h-14">
        <span className="flex items-center gap-2 text-[15px] font-bold text-gray-900"><ChefHat className="w-5 h-5 text-gray-500" /> Envoyer en cuisine</span>
        <input type="checkbox" checked={cuisine} onChange={e => setCuisine(e.target.checked)} className="w-6 h-6 accent-brand-500" />
      </label>
      {!cuisine && <p className="text-[13px] font-semibold text-gray-500 -mt-2">La vente est notée comme déjà servie (boissons, plats déjà prêts).</p>}

      <BoutonPrincipal onClick={valider} disabled={envoi || insuffisant} couleur="bg-brand-500">
        {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />} Valider la vente
      </BoutonPrincipal>
    </Fenetre>
  )
}

// ── Vente validée ────────────────────────────────────────────
export function VenteValidee({ vente, rendu, onNouvelle }) {
  useEffect(() => {
    const t = setTimeout(onNouvelle, rendu ? 20000 : 3500)
    return () => clearTimeout(t)
  }, [onNouvelle, rendu])
  return (
    <div className="fixed inset-0 z-[80] bg-white flex flex-col items-center justify-center gap-4 px-6 text-center" role="dialog" aria-label="Vente encaissée">
      <span className="w-20 h-20 rounded-full bg-brand-500 text-white flex items-center justify-center"><Check className="w-10 h-10" strokeWidth={3} /></span>
      <p className="text-2xl font-extrabold text-gray-900">Vente encaissée</p>
      <p className="text-sm font-bold text-gray-500">Ticket n° {numeroTicket(vente.id)} · {formatCurrency(vente.total)}</p>
      {rendu > 0 && (
        <div className="rounded-3xl bg-gray-50 px-8 py-5">
          <p className="text-sm font-bold text-gray-500">Monnaie à rendre</p>
          <p className="text-5xl font-extrabold text-gray-900 tabular-nums">{formatCurrency(rendu)}</p>
        </div>
      )}
      <button onClick={onNouvelle} className="mt-2 h-14 px-10 rounded-2xl bg-gray-900 text-white text-[16px] font-extrabold">Nouvelle vente</button>
    </div>
  )
}

// ── Ventes de la caisse en cours ─────────────────────────────
export function FenetreVentes({ ventes, enAttente, chargement, onAnnuler, onReessayer, onOublier, onFermer }) {
  const [annulation, setAnnulation] = useState(null)
  const [motif, setMotif] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function confirmerAnnulation() {
    if (!motif.trim()) { toast.error('Indiquez pourquoi vous annulez'); return }
    setEnvoi(true)
    const ok = await onAnnuler(annulation.id, motif.trim())
    setEnvoi(false)
    if (ok) { setAnnulation(null); setMotif('') }
  }

  if (annulation) {
    return (
      <Fenetre titre={`Annuler le ticket n° ${numeroTicket(annulation.id)}`} onFermer={() => setAnnulation(null)}>
        <p className="text-sm font-semibold text-gray-500">
          {formatCurrency(annulation.montant_total)} — les plats ne seront pas facturés, le stock est remis.
        </p>
        <div className="flex flex-wrap gap-2">
          {['Erreur de saisie', 'Client parti', 'Plat indisponible', 'Mauvais mode de paiement'].map(m => (
            <button key={m} onClick={() => setMotif(m)}
                    className={`h-9 px-3 rounded-full border text-[13px] font-bold ${motif === m ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600'}`}>{m}</button>
          ))}
        </div>
        <input className={champ} value={motif} onChange={e => setMotif(e.target.value)} placeholder="Motif (obligatoire)" />
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setAnnulation(null)} className="h-12 rounded-xl border border-gray-200 font-bold">Ne pas annuler</button>
          <button onClick={confirmerAnnulation} disabled={envoi}
                  className="h-12 rounded-xl bg-terracotta-600 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
            {envoi && <Loader2 className="w-4 h-4 animate-spin" />} Annuler la vente
          </button>
        </div>
      </Fenetre>
    )
  }

  return (
    <Fenetre titre="Ventes de la caisse" onFermer={onFermer} large>
      {enAttente.length > 0 && (
        <ul className="flex flex-col gap-2">
          {enAttente.map(({ vente, statut, erreur }) => (
            <li key={vente.id} className={`rounded-2xl px-4 py-3 flex items-center gap-3 ${statut === 'erreur' ? 'bg-terracotta-50' : 'bg-amber-50'}`}>
              {statut === 'erreur' ? <AlertTriangle className="w-5 h-5 text-terracotta-700 shrink-0" /> : <CloudOff className="w-5 h-5 text-amber-700 shrink-0" />}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold text-gray-900">
                  {heure(vente.cree_le)} · n° {numeroTicket(vente.id)} · {formatCurrency(vente.total_affiche ?? 0)}
                </span>
                <span className="block text-[13px] font-semibold text-gray-600 truncate">
                  {statut === 'erreur' ? `Refusée : ${erreur}` : 'Pas encore envoyée — elle partira dès que la connexion revient'}
                </span>
              </span>
              {statut === 'erreur' && (
                <span className="flex gap-1 shrink-0">
                  <button onClick={() => onReessayer(vente.id)} aria-label="Réessayer" className="w-10 h-10 rounded-full bg-white flex items-center justify-center"><RotateCcw className="w-4 h-4" /></button>
                  <button onClick={() => onOublier(vente.id)} aria-label="Supprimer" className="w-10 h-10 rounded-full bg-white flex items-center justify-center"><Trash2 className="w-4 h-4 text-terracotta-700" /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {chargement ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div>
        : ventes.length === 0 && enAttente.length === 0 ? <p className="text-sm font-semibold text-gray-400 text-center py-8">Aucune vente pour l'instant.</p>
        : (
          <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
            {ventes.map(v => {
              const annulee = v.statut === 'annulée'
              return (
                <li key={v.id} className={`px-4 py-3 flex items-center gap-3 ${annulee ? 'opacity-50' : ''}`}>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-extrabold text-gray-900">
                      {heure(v.created_at)} · n° {numeroTicket(v.id)}{v.table_nom ? ` · Table ${v.table_nom}` : ''}
                    </span>
                    <span className="block text-[13px] font-semibold text-gray-500 truncate">
                      {(v.order_items ?? []).map(l => `${l.quantite}× ${l.menu_item?.nom ?? 'Plat'}${l.variante ? ` (${l.variante})` : ''}${l.offert ? ' offert' : ''}`).join(', ')}
                    </span>
                    {annulee && <span className="block text-[12px] font-bold text-terracotta-700">Annulée : {v.motif_refus}</span>}
                  </span>
                  <span className="text-right shrink-0">
                    <span className={`block text-[15px] font-extrabold tabular-nums ${annulee ? 'line-through' : 'text-gray-900'}`}>{formatCurrency(v.montant_total)}</span>
                    <span className="block text-[12px] font-bold text-gray-400">{v.mode_paiement === 'cash' ? 'Espèces' : 'Mobile Money'}</span>
                  </span>
                  {!annulee && (
                    <button onClick={() => setAnnulation(v)} className="h-9 px-3 rounded-full border border-gray-200 text-[13px] font-bold text-gray-600 shrink-0">Annuler</button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
    </Fenetre>
  )
}

// ── Sortie / entrée d'espèces ────────────────────────────────
export function FenetreMouvement({ onValider, onFermer }) {
  const [sens, setSens] = useState('sortie')
  const [montant, setMontant] = useState('')
  const [motif, setMotif] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function valider(e) {
    e.preventDefault()
    if (!entier(montant)) { toast.error('Indiquez le montant'); return }
    if (!motif.trim()) { toast.error('Indiquez le motif'); return }
    setEnvoi(true)
    await onValider(sens, entier(montant), motif.trim())
    setEnvoi(false)
  }

  return (
    <Fenetre titre="Sortie ou entrée d'espèces" onFermer={onFermer}>
      <form onSubmit={valider} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-gray-100">
          {[['sortie', "Je retire de l'argent"], ['entree', "J'ajoute de l'argent"]].map(([id, label]) => (
            <button type="button" key={id} onClick={() => setSens(id)}
                    className={`h-11 rounded-xl text-[13px] font-extrabold ${sens === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>{label}</button>
          ))}
        </div>
        <input className={`${champ} h-14 text-xl font-extrabold text-center`} inputMode="numeric" value={montant}
               onChange={e => setMontant(e.target.value)} placeholder="Montant FCFA" autoFocus />
        <div className="flex flex-wrap gap-2">
          {(sens === 'sortie' ? ['Achat au marché', 'Gaz', 'Transport', 'Avance salaire'] : ['Monnaie ajoutée', 'Erreur corrigée']).map(m => (
            <button type="button" key={m} onClick={() => setMotif(m)}
                    className={`h-9 px-3 rounded-full border text-[13px] font-bold ${motif === m ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600'}`}>{m}</button>
          ))}
        </div>
        <input className={champ} value={motif} onChange={e => setMotif(e.target.value)} placeholder="Motif (obligatoire)" />
        <BoutonPrincipal type="submit" disabled={envoi}>{envoi && <Loader2 className="w-5 h-5 animate-spin" />} Enregistrer</BoutonPrincipal>
      </form>
    </Fenetre>
  )
}

// ── Fermeture de la caisse ───────────────────────────────────
function Ligne({ label, valeur, fort = false, signe = '' }) {
  return (
    <div className={`flex items-center justify-between ${fort ? 'text-[16px] font-extrabold text-gray-900' : 'text-sm font-semibold text-gray-600'}`}>
      <span>{label}</span><span className="tabular-nums whitespace-nowrap pl-3">{signe}{formatCurrency(valeur ?? 0)}</span>
    </div>
  )
}

export function FenetreFermeture({ chiffres, nbEnAttente, onFermerCaisse, onFermer }) {
  const [comptees, setComptees] = useState('')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const attendues = chiffres ? especesAttendues({
    fondDepart: chiffres.fond_depart, totalEspeces: chiffres.total_especes, entrees: chiffres.entrees, sorties: chiffres.sorties,
  }) : 0
  const ecart = comptees === '' ? null : entier(comptees) - attendues

  async function valider() {
    if (comptees === '') { toast.error('Comptez les espèces du tiroir'); return }
    setEnvoi(true)
    await onFermerCaisse(entier(comptees), note)
    setEnvoi(false)
  }

  return (
    <Fenetre titre="Fermer la caisse" onFermer={onFermer}>
      {nbEnAttente > 0 && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-800 flex gap-2">
          <CloudOff className="w-5 h-5 shrink-0" />
          {nbEnAttente} vente{nbEnAttente > 1 ? 's' : ''} pas encore envoyée{nbEnAttente > 1 ? 's' : ''}. Retrouvez une connexion avant de fermer, sinon elles ne seront pas comptées.
        </p>
      )}
      {!chiffres ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div> : (
        <>
          <div className="rounded-2xl bg-gray-50 p-4 flex flex-col gap-1.5">
            <Ligne label={`Ventes (${chiffres.nb_ventes})`} valeur={chiffres.total_ventes} fort />
            <Ligne label="dont espèces" valeur={chiffres.total_especes} />
            <Ligne label="dont Mobile Money" valeur={chiffres.total_mobile_money} />
            {chiffres.total_remises > 0 && <Ligne label="Remises accordées" valeur={chiffres.total_remises} />}
            {chiffres.nb_annulees > 0 && <p className="text-sm font-semibold text-gray-500">{chiffres.nb_annulees} vente{chiffres.nb_annulees > 1 ? 's' : ''} annulée{chiffres.nb_annulees > 1 ? 's' : ''}</p>}
          </div>
          <div className="rounded-2xl border border-gray-200 p-4 flex flex-col gap-1.5">
            <Ligne label="Fond de départ" valeur={chiffres.fond_depart} />
            <Ligne label="Ventes en espèces" valeur={chiffres.total_especes} signe="+ " />
            {chiffres.entrees > 0 && <Ligne label="Entrées" valeur={chiffres.entrees} signe="+ " />}
            {chiffres.sorties > 0 && <Ligne label="Sorties" valeur={chiffres.sorties} signe="− " />}
            <div className="border-t border-gray-100 my-1" />
            <Ligne label="Espèces attendues dans le tiroir" valeur={attendues} fort />
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Espèces comptées dans le tiroir</span>
            <input className={`${champ} h-14 text-xl font-extrabold text-center`} inputMode="numeric" value={comptees}
                   onChange={e => setComptees(e.target.value)} placeholder="Comptez les billets et pièces" />
          </label>
          {ecart !== null && (
            <p className={`rounded-2xl px-4 py-3 text-[15px] font-extrabold flex justify-between ${ecart === 0 ? 'bg-brand-50 text-brand-700' : 'bg-terracotta-50 text-terracotta-700'}`}>
              <span>{ecart === 0 ? 'La caisse est juste' : ecart > 0 ? 'Il y a trop' : 'Il manque'}</span>
              <span className="tabular-nums">{ecart !== 0 && formatCurrency(Math.abs(ecart))}</span>
            </p>
          )}
          <input className={champ} value={note} onChange={e => setNote(e.target.value)} placeholder="Note (facultatif)" />
          <BoutonPrincipal onClick={valider} disabled={envoi || nbEnAttente > 0}>
            {envoi && <Loader2 className="w-5 h-5 animate-spin" />} Fermer la caisse
          </BoutonPrincipal>
        </>
      )}
    </Fenetre>
  )
}

// ── Rapport de fermeture ─────────────────────────────────────
export function RapportFermeture({ session, onFermer }) {
  return (
    <Fenetre titre="Caisse fermée" onFermer={onFermer}>
      <p className="text-sm font-semibold text-gray-500">
        Ouverte à {heure(session.ouverte_at)}, fermée à {heure(session.fermee_at)}.
      </p>
      <div className="rounded-2xl bg-gray-50 p-4 flex flex-col gap-1.5">
        <Ligne label={`Ventes (${session.nb_ventes})`} valeur={session.total_ventes} fort />
        <Ligne label="Espèces" valeur={session.total_especes} />
        <Ligne label="Mobile Money" valeur={session.total_mobile_money} />
        {session.total_remises > 0 && <Ligne label="Remises" valeur={session.total_remises} />}
      </div>
      <div className="rounded-2xl border border-gray-200 p-4 flex flex-col gap-1.5">
        <Ligne label="Espèces attendues" valeur={session.especes_attendues} />
        <Ligne label="Espèces comptées" valeur={session.especes_comptees} />
        <div className="border-t border-gray-100 my-1" />
        <div className={`flex justify-between text-[16px] font-extrabold ${session.ecart === 0 ? 'text-brand-700' : 'text-terracotta-700'}`}>
          <span>{session.ecart === 0 ? 'Caisse juste' : session.ecart > 0 ? 'Excédent' : 'Manque'}</span>
          <span className="tabular-nums">{session.ecart !== 0 && formatCurrency(Math.abs(session.ecart))}</span>
        </div>
      </div>
      <BoutonPrincipal onClick={onFermer}>Terminer</BoutonPrincipal>
    </Fenetre>
  )
}
