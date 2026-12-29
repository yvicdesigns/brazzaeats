import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Loader2, Search, Minus, Plus, Gift, Trash2, PauseCircle, Receipt, MoreVertical, CloudOff, Cloud,
  ChevronUp, User, Percent, Banknote, LockKeyhole, ShoppingBag, UtensilsCrossed,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useMyRestaurant } from '@/hooks/useMyRestaurant'
import { formatCurrency } from '@/utils/formatCurrency'
import { isRuptureStock } from '@/utils/disponibilite'
import { normaliserTel } from '@/utils/clients'
import {
  ajouterAuTicket, changerQuantite, offrirUn, totauxTicket, prixLigne, nouvelId, prixArticle,
} from '@/utils/caisse'
import { ajouterVente, ventesEnAttente, surChangement, synchroniser, reessayerVente, oublierVente } from '@/utils/caisseFile'
import {
  menuGarde, getMenuCaisse, sessionGardee, getSessionOuverte, ouvrirCaisse, getChiffres, fermerCaisse,
  mouvementCaisse, getVentesSession, annulerVente, chercherClient,
} from '@/services/caisseService'
import {
  champ, Fenetre, EcranOuverture, ChoixTaille, FenetreRemise, FenetreEncaissement, VenteValidee,
  FenetreVentes, FenetreMouvement, FenetreFermeture, RapportFermeture,
} from '@/components/caisse/FenetresCaisse'

const TICKET_VIDE = { lignes: [], surPlace: true, table: '', telephone: '', nom: '', remise: null, attenteId: null }
const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle) || 'null') ?? defaut } catch { return defaut } }
const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)) } catch { /* plein */ } }
const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

function useEnLigne() {
  const [enLigne, setEnLigne] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const on = () => setEnLigne(true)
    const off = () => setEnLigne(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return enLigne
}

// ── Tuile d'un plat ──────────────────────────────────────────
function TuilePlat({ item, quantite, onTouche }) {
  const rupture = isRuptureStock(item)
  const bloque = !item.disponible || rupture
  const aTailles = item.variantes?.length > 0
  return (
    <button onClick={onTouche} disabled={bloque}
            className={`relative text-left rounded-2xl border bg-white p-3 min-h-[92px] flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform
                        ${quantite > 0 ? 'border-brand-500 ring-1 ring-brand-500' : 'border-gray-200'} ${bloque ? 'opacity-40' : ''}`}>
      <span className={`text-[14px] font-bold text-gray-900 leading-snug line-clamp-2 ${quantite > 0 ? 'pr-7' : ''}`}>{item.nom}</span>
      <span className="text-[13px] font-extrabold text-gray-600 tabular-nums">
        {bloque ? (rupture ? 'Rupture' : 'Indisponible')
          : aTailles ? `dès ${formatCurrency(Math.min(...item.variantes.map(v => prixArticle(item, v.nom))))}` : formatCurrency(item.prix)}
      </span>
      {quantite > 0 && (
        <span className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-brand-500 text-white text-[12px] font-extrabold flex items-center justify-center">{quantite}</span>
      )}
    </button>
  )
}

// ── Contenu du ticket (colonne sur tablette, feuille sur téléphone) ──
function PanneauTicket({ ticket, setTicket, client, totaux, onRemise, onMettreDeCote, onEncaisser }) {
  const maj = (champs) => setTicket(t => ({ ...t, ...champs }))
  const [voirClient, setVoirClient] = useState(Boolean(ticket.telephone || ticket.nom))

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Sur place / à emporter */}
      <div className="px-4 pt-4 flex flex-col gap-2.5 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-gray-100">
          {[[true, 'Sur place', UtensilsCrossed], [false, 'À emporter', ShoppingBag]].map(([val, label, Icone]) => (
            <button key={label} onClick={() => maj({ surPlace: val })}
                    className={`h-10 rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 ${ticket.surPlace === val ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>
              <Icone className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {ticket.surPlace && (
            <input className={`${champ} h-10 text-sm flex-1`} value={ticket.table} onChange={e => maj({ table: e.target.value })} placeholder="Table (facultatif)" />
          )}
          <button onClick={() => setVoirClient(v => !v)}
                  className={`h-10 px-3 rounded-xl border text-[13px] font-bold flex items-center gap-1.5 shrink-0 ${ticket.telephone ? 'border-brand-500 text-brand-700 bg-brand-50' : 'border-gray-200 text-gray-600'} ${ticket.surPlace ? '' : 'flex-1 justify-center'}`}>
            <User className="w-4 h-4" /> {client?.nom || ticket.nom || 'Client'}
          </button>
        </div>
        {voirClient && (
          <div className="flex flex-col gap-2 rounded-2xl border border-gray-200 p-3">
            <input className={`${champ} h-10 text-sm`} type="tel" inputMode="tel" value={ticket.telephone}
                   onChange={e => maj({ telephone: e.target.value })} placeholder="Téléphone (carte de fidélité)" />
            <input className={`${champ} h-10 text-sm`} value={ticket.nom} onChange={e => maj({ nom: e.target.value })} placeholder="Nom (facultatif)" />
            {client && (
              <p className="text-[12px] font-bold text-brand-700">
                Client connu · {client.tampons} tampon{client.tampons > 1 ? 's' : ''}
                {client.recompenses_dispo > 0 ? ` · 🎁 récompense à donner (offrez l'article avec « Offrir »)` : ''}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Lignes */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        {ticket.lignes.length === 0 ? (
          <div className="h-full min-h-[120px] flex flex-col items-center justify-center gap-1 text-center">
            <Receipt className="w-8 h-8 text-gray-300" />
            <p className="text-sm font-bold text-gray-400">Touchez un plat pour l'ajouter</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {ticket.lignes.map(l => (
              <li key={l.cle} className="rounded-2xl border border-gray-100 bg-gray-50/60 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-bold text-gray-900 leading-snug">
                      {l.nom}{l.variante ? <span className="text-gray-500"> · {l.variante}</span> : null}
                    </span>
                    {l.offert
                      ? <span className="inline-flex items-center gap-1 text-[12px] font-extrabold text-brand-600"><Gift className="w-3.5 h-3.5" /> Offert</span>
                      : <span className="text-[12px] font-semibold text-gray-500 tabular-nums">{formatCurrency(l.prix)} l'unité</span>}
                  </span>
                  <span className="text-[14px] font-extrabold text-gray-900 tabular-nums">{formatCurrency(prixLigne(l))}</span>
                </div>
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center gap-1">
                    <button onClick={() => maj({ lignes: changerQuantite(ticket.lignes, l.cle, -1) })} aria-label="Un de moins"
                            className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center">
                      {l.quantite === 1 ? <Trash2 className="w-4 h-4 text-terracotta-600" /> : <Minus className="w-4 h-4" />}
                    </button>
                    <span className="w-8 text-center text-[15px] font-extrabold tabular-nums">{l.quantite}</span>
                    <button onClick={() => maj({ lignes: changerQuantite(ticket.lignes, l.cle, 1) })} aria-label="Un de plus"
                            className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {!l.offert && (
                    <button onClick={() => maj({ lignes: offrirUn(ticket.lignes, l.cle) })}
                            className="h-9 px-3 rounded-full text-[12px] font-bold text-gray-600 hover:bg-white flex items-center gap-1">
                      <Gift className="w-3.5 h-3.5" /> Offrir 1
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Totaux et actions */}
      <div className="shrink-0 border-t border-gray-100 px-4 pt-3 pb-4 flex flex-col gap-2.5 bg-white">
        <div className="flex items-center justify-between text-sm font-semibold text-gray-500">
          <span>Sous-total</span><span className="tabular-nums">{formatCurrency(totaux.sousTotal)}</span>
        </div>
        <button onClick={onRemise} disabled={!ticket.lignes.length}
                className="flex items-center justify-between text-sm font-bold disabled:opacity-40">
          <span className="flex items-center gap-1.5 text-gray-700"><Percent className="w-4 h-4" /> {totaux.montantRemise ? 'Remise' : 'Ajouter une remise'}</span>
          {totaux.montantRemise > 0 && <span className="tabular-nums text-brand-700">− {formatCurrency(totaux.montantRemise)}</span>}
        </button>
        <div className="flex items-center justify-between">
          <span className="text-[16px] font-extrabold text-gray-900">Total</span>
          <span className="text-2xl font-extrabold text-gray-900 tabular-nums tracking-tight">{formatCurrency(totaux.total)}</span>
        </div>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button onClick={onMettreDeCote} disabled={!ticket.lignes.length} aria-label="Mettre de côté"
                  className="h-14 px-4 rounded-2xl border border-gray-200 text-sm font-bold text-gray-700 flex items-center gap-1.5 disabled:opacity-40">
            <PauseCircle className="w-5 h-5" /> <span className="hidden sm:inline">De côté</span>
          </button>
          <button onClick={onEncaisser} disabled={!ticket.lignes.length}
                  className="h-14 rounded-2xl bg-brand-500 text-white text-[16px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-40">
            <Banknote className="w-5 h-5 shrink-0" /> Encaisser <span className="md:hidden xl:inline whitespace-nowrap">{totaux.total > 0 ? formatCurrency(totaux.total) : ''}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════
// Page Caisse — vente sur place et à emporter, sur tablette et téléphone,
// qui continue de marcher quand internet coupe.
// ══════════════════════════════════════════════════════════
export default function Caisse() {
  const { restaurant, loading: loadingResto } = useMyRestaurant()
  const rid = restaurant?.id
  const enLigne = useEnLigne()

  const [session, setSession] = useState(undefined)     // undefined = chargement, null = fermée
  const [menu, setMenu] = useState(null)
  const [recherche, setRecherche] = useState('')
  const [categorie, setCategorie] = useState('tout')
  const [ticket, setTicketBrut] = useState(TICKET_VIDE)
  const [attente, setAttente] = useState([])            // tickets mis de côté
  const [file, setFile] = useState([])                  // ventes pas encore envoyées
  const [client, setClient] = useState(null)
  const [fenetre, setFenetre] = useState(null)          // 'ticket' | 'encaisser' | 'remise' | 'ventes' | 'mouvement' | 'fermeture' | 'attente' | 'options'
  const [taille, setTaille] = useState(null)            // plat dont on choisit la taille
  const [validee, setValidee] = useState(null)
  const [rapport, setRapport] = useState(null)
  const [ventes, setVentes] = useState({ ventes: [], mouvements: [], chargement: false })
  const [chiffres, setChiffres] = useState(null)

  // ── Chargement : d'abord ce qui est gardé sur l'appareil, puis le serveur ──
  useEffect(() => {
    if (!rid) return
    const menuLocal = menuGarde(rid)
    if (menuLocal) setMenu(menuLocal)
    const sessionLocale = sessionGardee(rid)
    if (sessionLocale !== null) setSession(sessionLocale)
    setTicketBrut(lire(`zf-caisse-ticket:${rid}`, TICKET_VIDE))
    setAttente(lire(`zf-caisse-attente:${rid}`, []))
    setFile(ventesEnAttente(rid))

    getMenuCaisse(rid).then(({ data, error }) => {
      if (data) setMenu(data)
      else if (error && !menuLocal) { setMenu([]); toast.error('Impossible de charger le menu') }
    })
    getSessionOuverte(rid).then(({ data, error }) => {
      if (error && sessionLocale === null) { setSession(null); return }
      if (!error) setSession(data)
    })
    synchroniser()
    return surChangement(() => setFile(ventesEnAttente(rid)))
  }, [rid])

  // La caisse a-t-elle été fermée sur un autre appareil ? (vérifié en revenant sur l'écran)
  useEffect(() => {
    if (!rid) return
    const verifier = () => {
      if (document.hidden) return
      getSessionOuverte(rid).then(({ data, error, horsLigne }) => { if (!error && !horsLigne) setSession(data) })
      synchroniser()
    }
    document.addEventListener('visibilitychange', verifier)
    const t = setInterval(verifier, 60000)
    return () => { document.removeEventListener('visibilitychange', verifier); clearInterval(t) }
  }, [rid])

  // Le ticket en cours survit à un redémarrage de l'appareil
  const setTicket = useCallback((fn) => {
    setTicketBrut(t => {
      const suivant = typeof fn === 'function' ? fn(t) : fn
      if (rid) ecrire(`zf-caisse-ticket:${rid}`, suivant)
      return suivant
    })
  }, [rid])
  const majAttente = (liste) => { setAttente(liste); ecrire(`zf-caisse-attente:${rid}`, liste) }

  // Client reconnu par son numéro
  useEffect(() => {
    const tel = normaliserTel(ticket.telephone)
    setClient(null)
    if (!rid || !tel || tel.length < 9) return
    let annule = false
    const t = setTimeout(() => chercherClient(rid, tel).then(c => { if (!annule) setClient(c) }), 300)
    return () => { annule = true; clearTimeout(t) }
  }, [ticket.telephone, rid])

  // ── Menu affiché ────────────────────────────────────────────
  const categories = useMemo(() => {
    const m = new Map()
    for (const i of menu ?? []) if (i.categorie) m.set(i.categorie.id, i.categorie)
    return [...m.values()].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || a.nom.localeCompare(b.nom))
  }, [menu])

  const platsAffiches = useMemo(() => {
    const q = recherche.trim().toLowerCase()
    return (menu ?? [])
      .filter(i => categorie === 'tout' || i.categorie?.id === categorie)
      .filter(i => !q || i.nom.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.disponible) - Number(!b.disponible) || a.nom.localeCompare(b.nom))
  }, [menu, recherche, categorie])

  const quantiteParPlat = useMemo(() => {
    const q = {}
    for (const l of ticket.lignes) q[l.menu_item_id] = (q[l.menu_item_id] ?? 0) + l.quantite
    return q
  }, [ticket.lignes])

  const totaux = totauxTicket(ticket.lignes, ticket.remise)

  function toucherPlat(item) {
    if (item.variantes?.length > 0) { setTaille(item); return }
    setTicket(t => ({ ...t, lignes: ajouterAuTicket(t.lignes, item) }))
  }

  // ── Actions ─────────────────────────────────────────────────
  async function ouvrir(fond) {
    const { data, error } = await ouvrirCaisse(rid, fond)
    if (error) { toast.error(error); return }
    setSession(data)
    toast.success('Caisse ouverte')
  }

  function mettreDeCote() {
    const libelle = ticket.table ? `Table ${ticket.table}` : ticket.nom || client?.nom || `Ticket de ${heure(new Date().toISOString())}`
    const id = ticket.attenteId ?? nouvelId()
    majAttente([{ ...ticket, attenteId: id, libelle, mis_le: new Date().toISOString() }, ...attente.filter(a => a.attenteId !== id)])
    setTicket(TICKET_VIDE)
    setFenetre(null)
    toast.success(`${libelle} mis de côté`)
  }

  function reprendre(t) {
    if (ticket.lignes.length && ticket.attenteId !== t.attenteId) {
      // Le ticket en cours n'est pas perdu : il passe de côté à son tour
      const libelle = ticket.table ? `Table ${ticket.table}` : ticket.nom || `Ticket de ${heure(new Date().toISOString())}`
      const id = ticket.attenteId ?? nouvelId()
      majAttente([{ ...ticket, attenteId: id, libelle, mis_le: new Date().toISOString() }, ...attente.filter(a => a.attenteId !== id && a.attenteId !== t.attenteId)])
    } else {
      majAttente(attente.filter(a => a.attenteId !== t.attenteId))
    }
    setTicket({ ...TICKET_VIDE, ...t })
    setFenetre(null)
  }

  async function encaisser({ mode, especesRecues, envoyerCuisine }) {
    const vente = {
      id: nouvelId(),
      restaurant_id: rid,
      session_id: session.id,
      sur_place: ticket.surPlace,
      table_nom: ticket.surPlace ? ticket.table.trim() || null : null,
      mode_paiement: mode,
      especes_recues: especesRecues,
      remise: totaux.montantRemise,
      envoyer_cuisine: envoyerCuisine,
      telephone: normaliserTel(ticket.telephone),
      nom: ticket.nom.trim() || null,
      cree_le: new Date().toISOString(),
      lignes: ticket.lignes.map(l => ({ menu_item_id: l.menu_item_id, variante: l.variante, quantite: l.quantite, offert: l.offert })),
      total_affiche: totaux.total,   // pour l'affichage hors ligne (le serveur recalcule)
    }
    ajouterVente(vente)               // part tout de suite, ou dès que la connexion revient
    if (ticket.attenteId) majAttente(attente.filter(a => a.attenteId !== ticket.attenteId))
    setValidee({ vente: { id: vente.id, total: totaux.total }, rendu: mode === 'cash' ? Math.max(0, (especesRecues ?? 0) - totaux.total) : 0 })
    setTicket(TICKET_VIDE)
    setFenetre(null)
  }

  const chargerVentes = useCallback(async () => {
    if (!session?.id) return
    setVentes(v => ({ ...v, chargement: true }))
    const { data, error } = await getVentesSession(session.id)
    if (error) toast.error(enLigne ? 'Impossible de charger les ventes' : 'Pas de connexion : seules les ventes de cet appareil sont visibles')
    setVentes({ ventes: data?.ventes ?? [], mouvements: data?.mouvements ?? [], chargement: false })
  }, [session?.id, enLigne])

  async function annuler(id, motif) {
    const { error } = await annulerVente(id, motif)
    if (error) { toast.error(error); return false }
    toast.success('Vente annulée')
    chargerVentes()
    return true
  }

  async function ouvrirFermeture() {
    setFenetre('fermeture')
    setChiffres(null)
    await synchroniser()
    const { data, error } = await getChiffres(session.id)
    if (error) { toast.error('Pas de connexion : impossible de calculer la caisse'); setFenetre(null); return }
    setChiffres(data)
  }

  async function fermer(comptees, note) {
    const { data, error } = await fermerCaisse(rid, session.id, comptees, note)
    if (error) { toast.error(error); return }
    setFenetre(null)
    setRapport(data)
    setSession(null)
  }

  async function enregistrerMouvement(sens, montant, motif) {
    const { error } = await mouvementCaisse(session.id, sens, montant, motif)
    if (error) { toast.error(error); return }
    toast.success(sens === 'sortie' ? 'Sortie enregistrée' : 'Entrée enregistrée')
    setFenetre(null)
  }

  const nouvelleVente = useCallback(() => setValidee(null), [])

  // ── Rendu ───────────────────────────────────────────────────
  if (loadingResto || session === undefined) {
    return <div className="min-h-[70dvh] flex items-center justify-center"><Loader2 className="w-8 h-8 text-brand-500 animate-spin" /></div>
  }

  if (!session) {
    return (
      <>
        <EcranOuverture onOuvrir={ouvrir} horsLigne={!enLigne} />
        {rapport && <RapportFermeture session={rapport} onFermer={() => setRapport(null)} />}
      </>
    )
  }

  const nbFile = file.length
  const nbErreurs = file.filter(e => e.statut === 'erreur').length
  const ticketProps = {
    ticket, setTicket, client, totaux,
    onRemise: () => setFenetre('remise'),
    onMettreDeCote: mettreDeCote,
    onEncaisser: () => setFenetre('encaisser'),
  }

  return (
    <div className="bg-gray-50 md:h-[100dvh] md:flex md:flex-col">
      {/* ── Barre du haut ─────────────────────────────────── */}
      <header className="bg-white border-b border-gray-100 px-4 lg:px-6 pb-3 flex items-center gap-2 shrink-0 sticky top-0 z-20 md:static"
              style={{ paddingTop: `calc(${enLigne ? 0.75 : 2.75}rem + env(safe-area-inset-top))` }}>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-extrabold text-gray-900 leading-tight">Caisse</h1>
          <p className="text-[12px] font-bold text-gray-400">Ouverte à {heure(session.ouverte_at)}</p>
        </div>
        <span className={`h-9 px-3 rounded-full text-[12px] font-extrabold flex items-center gap-1.5 shrink-0
                          ${nbErreurs ? 'bg-terracotta-50 text-terracotta-700' : !enLigne || nbFile ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-500'}`}
              title={nbFile ? `${nbFile} vente(s) pas encore envoyée(s)` : 'Connecté'}>
          {!enLigne || nbFile ? <CloudOff className="w-4 h-4" /> : <Cloud className="w-4 h-4" />}
          {nbFile ? `${nbFile} à envoyer` : enLigne ? 'En ligne' : 'Hors ligne'}
        </span>
        {attente.length > 0 && (
          <button onClick={() => setFenetre('attente')}
                  className="h-9 px-3 rounded-full bg-gray-900 text-white text-[12px] font-extrabold flex items-center gap-1.5 shrink-0">
            <PauseCircle className="w-4 h-4" /> {attente.length}
          </button>
        )}
        <button onClick={() => { setFenetre('ventes'); chargerVentes() }}
                className="h-9 px-3 rounded-full border border-gray-200 text-[12px] font-extrabold text-gray-700 flex items-center gap-1.5 shrink-0">
          <Receipt className="w-4 h-4" /> <span className="hidden sm:inline">Ventes</span>
        </button>
        <button onClick={() => setFenetre('options')} aria-label="Plus d'options"
                className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center shrink-0">
          <MoreVertical className="w-4 h-4" />
        </button>
      </header>

      <div className="md:flex-1 md:min-h-0 md:flex">
        {/* ── Menu ──────────────────────────────────────────── */}
        <section className="md:flex-1 md:min-w-0 md:overflow-y-auto px-4 lg:px-6 pt-3 pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-6">
          <div className="sticky md:!top-0 z-10 bg-gray-50 pb-2 -mx-4 px-4 lg:-mx-6 lg:px-6 flex flex-col gap-2.5"
               style={{ top: `calc(${enLigne ? 4.25 : 6.25}rem + env(safe-area-inset-top))` }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="search" value={recherche} onChange={e => setRecherche(e.target.value)}
                     placeholder="Chercher un plat…" className={`${champ} pl-9 h-11`} />
            </div>
            {categories.length > 1 && (
              <div className="flex gap-2 overflow-x-auto -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {[{ id: 'tout', nom: 'Tout' }, ...categories].map(c => (
                  <button key={c.id} onClick={() => setCategorie(c.id)}
                          className={`h-9 px-3.5 rounded-full text-[13px] font-bold whitespace-nowrap border shrink-0
                                      ${categorie === c.id ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600'}`}>
                    {c.nom}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!menu ? (
            <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-brand-500 animate-spin" /></div>
          ) : platsAffiches.length === 0 ? (
            <p className="text-center text-sm font-bold text-gray-400 py-16">
              {menu.length === 0 ? 'Votre menu est vide : ajoutez vos plats dans « Menu ».' : 'Aucun plat ne correspond.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 pt-1">
              {platsAffiches.map(i => (
                <TuilePlat key={i.id} item={i} quantite={quantiteParPlat[i.id] ?? 0} onTouche={() => toucherPlat(i)} />
              ))}
            </div>
          )}
        </section>

        {/* ── Ticket : colonne à droite sur tablette et ordinateur ── */}
        <aside className="hidden md:flex md:flex-col w-[340px] lg:w-[380px] shrink-0 bg-white border-l border-gray-100 min-h-0">
          <PanneauTicket {...ticketProps} />
        </aside>
      </div>

      {/* ── Téléphone : barre du ticket au-dessus des onglets ── */}
      <div className="md:hidden fixed inset-x-0 z-30 px-3 pb-2" style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom))' }}>
        <button onClick={() => setFenetre('ticket')}
                className={`w-full h-14 rounded-2xl px-4 flex items-center gap-3 shadow-lg ${ticket.lignes.length ? 'bg-brand-500 text-white' : 'bg-gray-900 text-white'}`}>
          <span className="min-w-[28px] h-7 px-2 rounded-full bg-white/20 text-[13px] font-extrabold flex items-center justify-center">{totaux.nbArticles}</span>
          <span className="flex-1 text-left text-[15px] font-extrabold">{ticket.lignes.length ? 'Voir le ticket' : 'Ticket vide'}</span>
          <span className="text-[16px] font-extrabold tabular-nums">{formatCurrency(totaux.total)}</span>
          <ChevronUp className="w-5 h-5" />
        </button>
      </div>

      {/* ── Fenêtres ─────────────────────────────────────────── */}
      {fenetre === 'ticket' && (
        <div className="md:hidden fixed inset-0 z-[60] bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-label="Ticket">
          <div className="flex items-center justify-between px-4 h-14 border-b border-gray-100 shrink-0">
            <h2 className="text-lg font-extrabold">Ticket</h2>
            <button onClick={() => setFenetre(null)} className="h-10 px-4 rounded-full bg-gray-100 text-sm font-extrabold">Ajouter des plats</button>
          </div>
          <div className="flex-1 min-h-0">
            <PanneauTicket {...ticketProps} />
          </div>
        </div>
      )}

      {taille && (
        <ChoixTaille item={taille} onFermer={() => setTaille(null)}
                     onChoisir={(v) => { setTicket(t => ({ ...t, lignes: ajouterAuTicket(t.lignes, taille, v) })); setTaille(null) }} />
      )}
      {fenetre === 'remise' && (
        <FenetreRemise remise={ticket.remise} sousTotal={totaux.sousTotal} onFermer={() => setFenetre(null)}
                       onValider={(r) => { setTicket(t => ({ ...t, remise: r })); setFenetre(null) }} />
      )}
      {fenetre === 'encaisser' && <FenetreEncaissement total={totaux.total} onValider={encaisser} onFermer={() => setFenetre(null)} />}
      {fenetre === 'ventes' && (
        <FenetreVentes ventes={ventes.ventes} enAttente={file} chargement={ventes.chargement} onAnnuler={annuler}
                       onReessayer={(id) => reessayerVente(id).then(chargerVentes)}
                       onOublier={(id) => { if (window.confirm('Supprimer cette vente refusée ? Elle ne sera jamais enregistrée.')) oublierVente(id) }}
                       onFermer={() => setFenetre(null)} />
      )}
      {fenetre === 'attente' && (
        <Fenetre titre="Tickets mis de côté" onFermer={() => setFenetre(null)}>
          <ul className="flex flex-col gap-2">
            {attente.map(t => {
              const tot = totauxTicket(t.lignes, t.remise)
              return (
                <li key={t.attenteId} className="flex items-center gap-2">
                  <button onClick={() => reprendre(t)} className="flex-1 min-w-0 rounded-2xl border border-gray-200 px-4 py-3 text-left hover:border-gray-300">
                    <span className="block text-[15px] font-extrabold text-gray-900 truncate">{t.libelle}</span>
                    <span className="block text-[13px] font-semibold text-gray-500">{tot.nbArticles} article{tot.nbArticles > 1 ? 's' : ''} · {formatCurrency(tot.total)} · depuis {heure(t.mis_le)}</span>
                  </button>
                  <button onClick={() => { if (window.confirm(`Supprimer « ${t.libelle} » ?`)) majAttente(attente.filter(a => a.attenteId !== t.attenteId)) }}
                          aria-label="Supprimer ce ticket mis de côté" className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-gray-50">
                    <Trash2 className="w-4 h-4 text-terracotta-600" />
                  </button>
                </li>
              )
            })}
          </ul>
        </Fenetre>
      )}
      {fenetre === 'options' && (
        <Fenetre titre="Caisse" onFermer={() => setFenetre(null)}>
          <button onClick={() => setFenetre('mouvement')} className="h-14 rounded-2xl border border-gray-200 px-4 text-left text-[15px] font-bold flex items-center gap-3">
            <Banknote className="w-5 h-5 text-gray-500" /> Sortie ou entrée d'espèces
          </button>
          <button onClick={() => { setFenetre('ventes'); chargerVentes() }} className="h-14 rounded-2xl border border-gray-200 px-4 text-left text-[15px] font-bold flex items-center gap-3">
            <Receipt className="w-5 h-5 text-gray-500" /> Ventes de la caisse
          </button>
          <button onClick={ouvrirFermeture} className="h-14 rounded-2xl bg-gray-900 text-white px-4 text-left text-[15px] font-extrabold flex items-center gap-3">
            <LockKeyhole className="w-5 h-5" /> Fermer la caisse
          </button>
        </Fenetre>
      )}
      {fenetre === 'mouvement' && <FenetreMouvement onValider={enregistrerMouvement} onFermer={() => setFenetre(null)} />}
      {fenetre === 'fermeture' && (
        <FenetreFermeture chiffres={chiffres} nbEnAttente={nbFile} onFermerCaisse={fermer} onFermer={() => setFenetre(null)} />
      )}
      {validee && <VenteValidee vente={validee.vente} rendu={validee.rendu} onNouvelle={nouvelleVente} />}
    </div>
  )
}
