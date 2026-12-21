import { useState, useEffect, useMemo, useCallback } from 'react'
import { Loader2, Plus, X, Search, AlertTriangle, Trash2, ChevronRight, PackagePlus, ClipboardCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { useMyRestaurant } from '@/hooks/useMyRestaurant'
import { formatCurrency } from '@/utils/formatCurrency'
import {
  getStock, creerProduit, modifierProduit, supprimerProduit, ajusterStock,
  enregistrerRecette, enregistrerInventaire, getInventaires,
} from '@/services/stockService'
import {
  UNITES, CATEGORIES_PRODUIT, SEUIL_BIENTOT_FINI, JOURS_VISES,
  libelleUnite, formatQuantite, portionsDuPlat, enAlerte, listeDesCourses, valeurDuStock,
} from '@/utils/stock'

const ONGLETS = [
  { id: 'plats',      label: 'Plats' },
  { id: 'produits',   label: 'Produits' },
  { id: 'recettes',   label: 'Recettes' },
  { id: 'inventaire', label: 'Inventaire' },
  { id: 'courses',    label: 'Courses' },
]

const champ = 'w-full h-12 rounded-xl border border-gray-200 px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-brand-400'
const nombre = (v) => Number(String(v).replace(',', '.'))

// ── Fenêtre (feuille du bas sur téléphone) ───────────────────
function Fenetre({ titre, onFermer, children }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={titre}>
      <button className="absolute inset-0 bg-gray-900/40" aria-label="Fermer" onClick={onFermer} />
      <div className="relative bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-gray-900">{titre}</h2>
          <button onClick={onFermer} aria-label="Fermer" className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center hover:bg-gray-50">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Vide({ titre, texte, action }) {
  return (
    <div className="text-center py-14 px-6 flex flex-col items-center gap-2">
      <p className="text-base font-extrabold text-gray-900">{titre}</p>
      <p className="text-sm font-semibold text-gray-500 max-w-sm">{texte}</p>
      {action}
    </div>
  )
}

// ── Fiche produit (création / modification) ───────────────────
function FicheProduit({ produit, onEnregistrer, onSupprimer, onFermer }) {
  const [f, setF] = useState({
    nom: produit?.nom ?? '',
    unite: produit?.unite ?? 'kg',
    categorie: produit?.categorie ?? 'ingredient',
    stock_actuel: '',
    seuil_alerte: produit?.seuil_alerte ?? '',
    cout_unitaire: produit?.cout_unitaire ?? '',
    actif: produit?.actif ?? true,
  })
  const [envoi, setEnvoi] = useState(false)
  const maj = (k) => (e) => setF(x => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function valider(e) {
    e.preventDefault()
    if (!f.nom.trim()) { toast.error('Donnez un nom au produit'); return }
    setEnvoi(true)
    await onEnregistrer({
      nom: f.nom.trim(), unite: f.unite, categorie: f.categorie, actif: f.actif,
      seuil_alerte: Math.max(0, nombre(f.seuil_alerte) || 0),
      cout_unitaire: Math.max(0, nombre(f.cout_unitaire) || 0),
      ...(produit ? {} : { stock_actuel: Math.max(0, nombre(f.stock_actuel) || 0) }),
    })
    setEnvoi(false)
  }

  return (
    <Fenetre titre={produit ? 'Modifier le produit' : 'Nouveau produit'} onFermer={onFermer}>
      <form onSubmit={valider} className="flex flex-col gap-3.5" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Nom</span>
          <input className={champ} value={f.nom} onChange={maj('nom')} placeholder="Ex. Riz, Poulet entier, Coca 33 cl" autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Type</span>
            <select className={champ} value={f.categorie} onChange={maj('categorie')}>
              {CATEGORIES_PRODUIT.map(c => <option key={c.id} value={c.id}>{c.label.replace(/s$/, '')}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Compté en</span>
            <select className={champ} value={f.unite} onChange={maj('unite')}>
              {UNITES.map(u => <option key={u.id} value={u.id}>{u.long}</option>)}
            </select>
          </label>
        </div>
        {!produit && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Stock actuel ({libelleUnite(f.unite)})</span>
            <input className={champ} inputMode="decimal" value={f.stock_actuel} onChange={maj('stock_actuel')} placeholder="0" />
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Alerte sous ({libelleUnite(f.unite)})</span>
            <input className={champ} inputMode="decimal" value={f.seuil_alerte} onChange={maj('seuil_alerte')} placeholder="0" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">Prix d'achat / {libelleUnite(f.unite)}</span>
            <input className={champ} inputMode="numeric" value={f.cout_unitaire} onChange={maj('cout_unitaire')} placeholder="FCFA" />
          </label>
        </div>
        {produit && (
          <label className="flex items-center gap-3 text-sm font-bold text-gray-700">
            <input type="checkbox" checked={f.actif} onChange={maj('actif')} className="w-5 h-5 accent-brand-500" />
            Produit utilisé (décocher pour l'ignorer dans les calculs)
          </label>
        )}
        <button type="submit" disabled={envoi}
                className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />} Enregistrer
        </button>
        {produit && (
          <button type="button" onClick={onSupprimer}
                  className="h-11 rounded-xl text-terracotta-700 font-bold text-sm flex items-center justify-center gap-2 hover:bg-terracotta-50">
            <Trash2 className="w-4 h-4" /> Supprimer ce produit
          </button>
        )}
      </form>
    </Fenetre>
  )
}

// ── Entrée / sortie de stock ─────────────────────────────────
const SENS = [
  { id: 'achat',      label: 'Achat / livraison', signe: 1,  aide: 'Ce que vous venez d\'acheter ou de recevoir.' },
  { id: 'perte',      label: 'Perte / casse',     signe: -1, aide: 'Produit jeté, abîmé, cassé ou consommé hors commande.' },
]

function Mouvement({ produit, onValider, onFermer }) {
  const [sens, setSens] = useState('achat')
  const [qte, setQte] = useState('')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const s = SENS.find(x => x.id === sens)

  async function valider(e) {
    e.preventDefault()
    const q = nombre(qte)
    if (!(q > 0)) { toast.error('Indiquez une quantité'); return }
    setEnvoi(true)
    await onValider(q * s.signe, sens, note)
    setEnvoi(false)
  }

  return (
    <Fenetre titre={produit.nom} onFermer={onFermer}>
      <p className="text-sm font-semibold text-gray-600 -mt-2">
        En stock : <span className="font-extrabold text-gray-900">{formatQuantite(produit.stock_actuel, produit.unite)}</span>
      </p>
      <form onSubmit={valider} className="flex flex-col gap-3.5" noValidate>
        <div role="tablist" className="grid grid-cols-2 gap-0.5 p-[3px] rounded-xl bg-gray-100">
          {SENS.map(x => (
            <button type="button" key={x.id} role="tab" aria-selected={sens === x.id} onClick={() => setSens(x.id)}
                    className={`h-10 rounded-[9px] text-[13px] ${sens === x.id ? 'bg-white shadow-sm font-extrabold text-gray-900' : 'font-bold text-gray-600'}`}>
              {x.label}
            </button>
          ))}
        </div>
        <p className="text-[13px] font-semibold text-gray-500 -mt-1">{s.aide}</p>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Quantité ({libelleUnite(produit.unite)})</span>
          <input className={champ} inputMode="decimal" value={qte} onChange={e => setQte(e.target.value)} autoFocus />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-gray-700">Note (facultatif)</span>
          <input className={champ} value={note} onChange={e => setNote(e.target.value)} placeholder={sens === 'achat' ? 'Ex. Marché Total' : 'Ex. sac abîmé'} />
        </label>
        <button type="submit" disabled={envoi}
                className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
          {envoi && <Loader2 className="w-5 h-5 animate-spin" />}
          {sens === 'achat' ? 'Ajouter au stock' : 'Retirer du stock'}
        </button>
      </form>
    </Fenetre>
  )
}

// ── Recette d'un plat ────────────────────────────────────────
function EditeurRecette({ plat, lignesInitiales, produits, onEnregistrer, onFermer }) {
  const [lignes, setLignes] = useState(lignesInitiales.map(l => ({ produit_id: l.produit_id, quantite: String(l.quantite) })))
  const [envoi, setEnvoi] = useState(false)
  const actifs = produits.filter(p => p.actif)
  const parId = Object.fromEntries(produits.map(p => [p.id, p]))
  const dispo = actifs.filter(p => !lignes.some(l => l.produit_id === p.id))

  async function valider() {
    const propres = lignes.filter(l => l.produit_id).map(l => ({ produit_id: l.produit_id, quantite: nombre(l.quantite) }))
    if (propres.some(l => !(l.quantite > 0))) { toast.error('Chaque produit a besoin d\'une quantité'); return }
    setEnvoi(true)
    await onEnregistrer(propres)
    setEnvoi(false)
  }

  return (
    <Fenetre titre={`Recette · ${plat.nom}`} onFermer={onFermer}>
      <p className="text-sm font-semibold text-gray-600 -mt-2">
        Ce que <span className="font-extrabold text-gray-900">une portion</span> consomme, dans l'unité de chaque produit.
        Exemple : 0,2 kg de riz, 1 pièce de poulet.
      </p>
      {actifs.length === 0 ? (
        <p className="text-sm font-bold text-terracotta-700 bg-terracotta-50 rounded-xl p-3">
          Ajoutez d'abord vos produits dans l'onglet « Produits ».
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {lignes.map((l, i) => {
            const p = parId[l.produit_id]
            return (
              <div key={l.produit_id || i} className="flex items-center gap-2">
                <span className="flex-1 min-w-0 text-[15px] font-bold text-gray-900 truncate">{p?.nom ?? '?'}</span>
                <input aria-label={`Quantité de ${p?.nom}`} inputMode="decimal" value={l.quantite}
                       onChange={e => setLignes(ls => ls.map((x, j) => j === i ? { ...x, quantite: e.target.value } : x))}
                       className="w-24 h-11 rounded-xl border border-gray-200 px-3 text-right text-[15px] font-bold focus:outline-none focus:ring-2 focus:ring-brand-400" />
                <span className="w-12 text-sm font-semibold text-gray-500">{libelleUnite(p?.unite)}</span>
                <button type="button" aria-label={`Retirer ${p?.nom}`} onClick={() => setLignes(ls => ls.filter((_, j) => j !== i))}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-terracotta-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )
          })}
          {dispo.length > 0 && (
            <select value="" aria-label="Ajouter un produit à la recette"
                    onChange={e => e.target.value && setLignes(ls => [...ls, { produit_id: e.target.value, quantite: parId[e.target.value]?.unite === 'piece' ? '1' : '' }])}
                    className={`${champ} text-gray-600 font-semibold`}>
              <option value="">+ Ajouter un produit…</option>
              {dispo.map(p => <option key={p.id} value={p.id}>{p.nom} ({libelleUnite(p.unite)})</option>)}
            </select>
          )}
        </div>
      )}
      <button onClick={valider} disabled={envoi || actifs.length === 0}
              className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-50">
        {envoi && <Loader2 className="w-5 h-5 animate-spin" />}
        {lignes.length === 0 ? 'Enregistrer sans recette' : 'Enregistrer la recette'}
      </button>
    </Fenetre>
  )
}

// ── Onglet Plats : portions encore possibles ─────────────────
function OngletPlats({ plats, recettesParPlat, produitsParId, onRecette }) {
  const lignes = plats.map(pl => ({ plat: pl, ...portionsDuPlat(recettesParPlat[pl.id], produitsParId) }))
  const suivis = lignes.filter(l => l.possibles !== null).sort((a, b) => a.possibles - b.possibles)
  const nonSuivis = lignes.filter(l => l.possibles === null)

  if (!suivis.length) {
    return <Vide titre="Aucun plat suivi pour l'instant"
                 texte="Ajoutez vos produits, puis donnez la recette de vos plats : le nombre de portions encore possibles s'affichera ici."
                 action={nonSuivis[0] && <button onClick={() => onRecette(nonSuivis[0].plat)} className="mt-3 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-extrabold">Commencer une recette</button>} />
  }
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
        {suivis.map(({ plat, possibles, limitePar }) => {
          const fini = possibles === 0
          const bientot = !fini && possibles < SEUIL_BIENTOT_FINI
          return (
            <li key={plat.id}>
              <button onClick={() => onRecette(plat)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold text-gray-900 truncate">{plat.nom}</span>
                  <span className="block text-[13px] font-semibold text-gray-500 truncate">
                    {fini ? `Épuisé : plus de ${limitePar?.nom}` : `Limité par : ${limitePar?.nom}`}
                  </span>
                </span>
                <span className={`text-right tabular-nums ${fini ? 'text-terracotta-700' : bientot ? 'text-amber-700' : 'text-gray-900'}`}>
                  <span className="block text-xl font-extrabold leading-none">{possibles}</span>
                  <span className="block text-[11px] font-bold mt-1">{fini ? 'rupture' : bientot ? 'bientôt fini' : 'possibles'}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {nonSuivis.length > 0 && (
        <p className="text-[13px] font-semibold text-gray-500">
          {nonSuivis.length} plat{nonSuivis.length > 1 ? 's' : ''} sans recette : non suivi{nonSuivis.length > 1 ? 's' : ''}, toujours en vente. Ajoutez-leur une recette dans l'onglet « Recettes ».
        </p>
      )}
    </div>
  )
}

// ── Onglet Produits ──────────────────────────────────────────
function OngletProduits({ produits, onNouveau, onModifier, onMouvement }) {
  const [q, setQ] = useState('')
  const filtres = produits.filter(p => p.nom.toLowerCase().includes(q.trim().toLowerCase()))
  if (!produits.length) {
    return <Vide titre="Aucun produit en stock"
                 texte="Ajoutez ce que vous achetez : ingrédients (riz, poulet, huile…), boissons (à la bouteille) et emballages."
                 action={<button onClick={onNouveau} className="mt-3 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-extrabold flex items-center gap-2"><Plus className="w-4 h-4" /> Ajouter un produit</button>} />
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <label className="flex-1 flex items-center gap-2 h-11 rounded-xl bg-gray-50 border border-gray-200 px-3">
          <Search className="w-4 h-4 text-gray-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un produit" className="flex-1 bg-transparent text-sm focus:outline-none" />
        </label>
        <button onClick={onNouveau} className="h-11 px-4 rounded-xl bg-gray-900 text-white text-sm font-extrabold flex items-center gap-1.5 shrink-0">
          <Plus className="w-4 h-4" /> Produit
        </button>
      </div>
      {CATEGORIES_PRODUIT.map(cat => {
        const liste = filtres.filter(p => p.categorie === cat.id)
        if (!liste.length) return null
        return (
          <section key={cat.id} className="flex flex-col gap-2">
            <h2 className="text-[13px] font-extrabold text-gray-500 uppercase tracking-wide">{cat.label}</h2>
            <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
              {liste.map(p => {
                const alerte = enAlerte(p)
                return (
                  <li key={p.id} className={`flex items-center gap-2 pl-4 pr-2 py-2.5 ${p.actif ? '' : 'opacity-50'}`}>
                    <button onClick={() => onModifier(p)} className="flex-1 min-w-0 text-left py-1">
                      <span className="block text-[15px] font-bold text-gray-900 truncate">{p.nom}</span>
                      <span className={`block text-[13px] font-semibold ${alerte ? 'text-terracotta-700' : 'text-gray-500'}`}>
                        {formatQuantite(p.stock_actuel, p.unite)}{alerte ? ' · à racheter' : ''}{!p.actif ? ' · non utilisé' : ''}
                      </span>
                    </button>
                    <button onClick={() => onMouvement(p)} aria-label={`Entrée ou sortie de stock pour ${p.nom}`}
                            className="h-10 px-3 rounded-xl border border-gray-200 text-sm font-extrabold text-brand-500 flex items-center gap-1.5 hover:bg-gray-50">
                      <PackagePlus className="w-4 h-4" /> <span className="hidden sm:inline">Mouvement</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      <p className="text-[13px] font-semibold text-gray-500">
        Valeur du stock : <span className="font-extrabold text-gray-900">{formatCurrency(valeurDuStock(produits))}</span> (selon les prix d'achat saisis).
      </p>
    </div>
  )
}

// ── Onglet Recettes ──────────────────────────────────────────
function OngletRecettes({ plats, recettesParPlat, produitsParId, onRecette }) {
  const [q, setQ] = useState('')
  const filtres = plats.filter(p => p.nom.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 h-11 rounded-xl bg-gray-50 border border-gray-200 px-3">
        <Search className="w-4 h-4 text-gray-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un plat" className="flex-1 bg-transparent text-sm focus:outline-none" />
      </label>
      <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
        {filtres.map(pl => {
          const lignes = recettesParPlat[pl.id] ?? []
          return (
            <li key={pl.id}>
              <button onClick={() => onRecette(pl)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold text-gray-900 truncate">{pl.nom}</span>
                  <span className="block text-[13px] font-semibold text-gray-500 truncate">
                    {lignes.length
                      ? lignes.map(l => `${formatQuantite(l.quantite, produitsParId[l.produit_id]?.unite)} ${produitsParId[l.produit_id]?.nom ?? ''}`).join(' · ')
                      : 'Pas de recette'}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ── Onglet Inventaire ────────────────────────────────────────
function OngletInventaire({ restaurantId, produits, onTermine }) {
  const actifs = produits.filter(p => p.actif)
  const [comptes, setComptes] = useState({})
  const [motifs, setMotifs] = useState({})
  const [envoi, setEnvoi] = useState(false)
  const [historique, setHistorique] = useState(null)

  useEffect(() => {
    getInventaires(restaurantId).then(({ data }) => setHistorique(data ?? []))
  }, [restaurantId])

  const saisis = actifs.filter(p => comptes[p.id] !== undefined && comptes[p.id] !== '')
  const ecart = (p) => nombre(comptes[p.id]) - Number(p.stock_actuel)

  async function valider() {
    if (!saisis.length) { toast.error('Comptez au moins un produit'); return }
    setEnvoi(true)
    const { error } = await enregistrerInventaire(restaurantId,
      saisis.map(p => ({ produit_id: p.id, compte: Math.max(0, nombre(comptes[p.id]) || 0), motif: motifs[p.id] ?? null })))
    setEnvoi(false)
    if (error) { toast.error(error); return }
    toast.success('Inventaire enregistré : le stock est corrigé')
    setComptes({}); setMotifs({})
    getInventaires(restaurantId).then(({ data }) => setHistorique(data ?? []))
    onTermine()
  }

  if (!actifs.length) return <Vide titre="Rien à compter" texte="Ajoutez d'abord vos produits dans l'onglet « Produits »." />
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm font-semibold text-gray-600">
        Comptez ce qu'il reste vraiment en réserve et en cuisine. Laissez vide ce que vous ne comptez pas aujourd'hui.
        À l'enregistrement, le stock est remplacé par vos chiffres et chaque écart est gardé.
      </p>
      <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
        {actifs.map(p => {
          const saisi = comptes[p.id] !== undefined && comptes[p.id] !== ''
          const e = saisi ? ecart(p) : 0
          return (
            <li key={p.id} className="px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold text-gray-900 truncate">{p.nom}</span>
                  <span className="block text-[13px] font-semibold text-gray-500">Prévu : {formatQuantite(p.stock_actuel, p.unite)}</span>
                </span>
                <input aria-label={`Quantité comptée de ${p.nom}`} inputMode="decimal" placeholder="Compté"
                       value={comptes[p.id] ?? ''} onChange={ev => setComptes(c => ({ ...c, [p.id]: ev.target.value }))}
                       className="w-24 h-11 rounded-xl border border-gray-200 px-3 text-right text-[15px] font-bold focus:outline-none focus:ring-2 focus:ring-brand-400" />
                <span className="w-10 text-sm font-semibold text-gray-500">{libelleUnite(p.unite)}</span>
              </div>
              {saisi && Math.abs(e) > 1e-9 && (
                <div className="flex items-center gap-2">
                  <span className={`text-[13px] font-extrabold ${e < 0 ? 'text-terracotta-700' : 'text-brand-500'}`}>
                    Écart {e > 0 ? '+' : ''}{formatQuantite(e, p.unite)}
                  </span>
                  <input aria-label={`Motif de l'écart pour ${p.nom}`} placeholder="Motif (casse, oubli…)"
                         value={motifs[p.id] ?? ''} onChange={ev => setMotifs(m => ({ ...m, [p.id]: ev.target.value }))}
                         className="flex-1 h-9 rounded-lg border border-gray-200 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <button onClick={valider} disabled={envoi || !saisis.length}
              className="h-[52px] rounded-xl bg-gray-900 text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-50">
        {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <ClipboardCheck className="w-5 h-5" />}
        Enregistrer l'inventaire{saisis.length ? ` (${saisis.length})` : ''}
      </button>

      {historique?.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-extrabold text-gray-500 uppercase tracking-wide">Inventaires précédents</h2>
          <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
            {historique.map(inv => {
              const ecarts = inv.lignes.filter(l => Math.abs(l.stock_compte - l.stock_attendu) > 1e-9)
              const perte = ecarts.reduce((s, l) => s + Math.min(0, l.stock_compte - l.stock_attendu) * l.cout_unitaire, 0)
              return (
                <li key={inv.id} className="px-4 py-3">
                  <p className="text-[15px] font-bold text-gray-900">
                    {new Date(inv.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <p className="text-[13px] font-semibold text-gray-500">
                    {inv.lignes.length} produit{inv.lignes.length > 1 ? 's' : ''} compté{inv.lignes.length > 1 ? 's' : ''} · {ecarts.length} écart{ecarts.length > 1 ? 's' : ''}
                    {perte < 0 ? ` · manque ${formatCurrency(-perte)}` : ''}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

// ── Onglet Courses ───────────────────────────────────────────
function OngletCourses({ produits, mouvements }) {
  const liste = listeDesCourses(produits, mouvements)
  if (!liste.length) {
    return <Vide titre="Rien à racheter pour l'instant"
                 texte="Un produit apparaît ici quand il passe sous son seuil d'alerte, ou quand il ne reste que 3 jours de réserve au rythme de vos ventes." />
  }
  const total = liste.reduce((s, l) => s + l.aAcheter * Number(l.produit.cout_unitaire || 0), 0)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm font-semibold text-gray-600">Quantités proposées pour tenir environ {JOURS_VISES} jours.</p>
      <ul className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
        {liste.map(({ produit: p, joursRestants, aAcheter }) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-gray-900 truncate">{p.nom}</span>
              <span className="block text-[13px] font-semibold text-gray-500">
                Reste {formatQuantite(p.stock_actuel, p.unite)}
                {joursRestants !== null ? ` · environ ${Math.max(0, Math.floor(joursRestants))} jour${Math.floor(joursRestants) > 1 ? 's' : ''}` : ''}
              </span>
            </span>
            <span className="text-right">
              <span className="block text-[15px] font-extrabold text-gray-900">{formatQuantite(Math.ceil(aAcheter * 100) / 100, p.unite)}</span>
              {Number(p.cout_unitaire) > 0 && <span className="block text-[12px] font-semibold text-gray-500">≈ {formatCurrency(Math.round(aAcheter * p.cout_unitaire))}</span>}
            </span>
          </li>
        ))}
      </ul>
      {total > 0 && <p className="text-sm font-bold text-gray-700">Budget estimé : {formatCurrency(Math.round(total))}</p>}
    </div>
  )
}

// ══════════════════════════════════════════════════════════
// Page Stock — chaque restaurant saisit ses produits et ses recettes ;
// le système calcule les portions possibles et suit chaque mouvement.
// ══════════════════════════════════════════════════════════
export default function Stock() {
  const { restaurant, loading: loadingResto } = useMyRestaurant()
  const [onglet, setOnglet] = useState('plats')
  const [donnees, setDonnees] = useState(null)
  const [fiche, setFiche] = useState(null)        // null | 'nouveau' | produit
  const [mouvement, setMouvement] = useState(null) // produit
  const [recette, setRecette] = useState(null)    // plat

  const charger = useCallback(async () => {
    if (!restaurant?.id) return
    const { data, error } = await getStock(restaurant.id)
    if (error) { toast.error('Impossible de charger le stock'); setDonnees({ produits: [], recettes: [], plats: [], mouvements: [] }); return }
    setDonnees(data)
  }, [restaurant?.id])

  useEffect(() => { charger() }, [charger])

  const produitsParId = useMemo(() => Object.fromEntries((donnees?.produits ?? []).map(p => [p.id, p])), [donnees])
  const recettesParPlat = useMemo(() => {
    const m = {}
    for (const r of donnees?.recettes ?? []) (m[r.menu_item_id] ??= []).push(r)
    return m
  }, [donnees])
  const nbAlertes = (donnees?.produits ?? []).filter(enAlerte).length

  async function enregistrerFiche(champs) {
    const { error } = fiche === 'nouveau'
      ? await creerProduit(restaurant.id, champs)
      : await modifierProduit(fiche.id, champs)
    if (error) { toast.error(error); return }
    toast.success(fiche === 'nouveau' ? 'Produit ajouté' : 'Produit modifié')
    setFiche(null); charger()
  }

  async function supprimerFiche() {
    if (!window.confirm(`Supprimer « ${fiche.nom} » ? Il sera aussi retiré des recettes.`)) return
    const { error } = await supprimerProduit(fiche.id)
    if (error) { toast.error(error); return }
    toast.success('Produit supprimé')
    setFiche(null); charger()
  }

  async function validerMouvement(quantite, type, note) {
    const { error } = await ajusterStock(mouvement.id, quantite, type, note)
    if (error) { toast.error(error); return }
    toast.success(quantite > 0 ? 'Stock ajouté' : 'Stock retiré')
    setMouvement(null); charger()
  }

  async function validerRecette(lignes) {
    const { error } = await enregistrerRecette(restaurant.id, recette.id, lignes)
    if (error) { toast.error(error); return }
    toast.success('Recette enregistrée')
    setRecette(null); charger()
  }

  const chargement = loadingResto || !donnees

  return (
    <div className="min-h-screen bg-white pb-28 lg:pb-10">
      <header className="max-w-3xl mx-auto px-5 lg:px-8 pt-12 md:pt-8 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Stock</h1>
            <p className="text-sm font-semibold text-gray-500 mt-0.5">Vos produits, vos recettes et ce qu'il vous reste.</p>
          </div>
          {nbAlertes > 0 && (
            <button onClick={() => setOnglet('courses')}
                    className="h-9 px-3 rounded-full bg-terracotta-50 text-terracotta-700 text-[13px] font-extrabold flex items-center gap-1.5 shrink-0">
              <AlertTriangle className="w-4 h-4" /> {nbAlertes} à racheter
            </button>
          )}
        </div>
        <div role="tablist" aria-label="Vue" className="flex gap-5 border-b border-gray-100 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ONGLETS.map(o => (
            <button key={o.id} role="tab" aria-selected={onglet === o.id} onClick={() => setOnglet(o.id)}
                    className={`h-11 -mb-px border-b-2 text-sm whitespace-nowrap ${onglet === o.id ? 'border-brand-500 text-brand-500 font-extrabold' : 'border-transparent text-gray-500 font-bold'}`}>
              {o.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 lg:px-8 pt-6">
        {chargement ? (
          <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-brand-500 animate-spin" /></div>
        ) : onglet === 'plats' ? (
          <OngletPlats plats={donnees.plats} recettesParPlat={recettesParPlat} produitsParId={produitsParId} onRecette={setRecette} />
        ) : onglet === 'produits' ? (
          <OngletProduits produits={donnees.produits} onNouveau={() => setFiche('nouveau')} onModifier={setFiche} onMouvement={setMouvement} />
        ) : onglet === 'recettes' ? (
          <OngletRecettes plats={donnees.plats} recettesParPlat={recettesParPlat} produitsParId={produitsParId} onRecette={setRecette} />
        ) : onglet === 'inventaire' ? (
          <OngletInventaire restaurantId={restaurant.id} produits={donnees.produits} onTermine={charger} />
        ) : (
          <OngletCourses produits={donnees.produits} mouvements={donnees.mouvements} />
        )}
      </main>

      {fiche && <FicheProduit produit={fiche === 'nouveau' ? null : fiche} onEnregistrer={enregistrerFiche} onSupprimer={supprimerFiche} onFermer={() => setFiche(null)} />}
      {mouvement && <Mouvement produit={mouvement} onValider={validerMouvement} onFermer={() => setMouvement(null)} />}
      {recette && (
        <EditeurRecette plat={recette} lignesInitiales={recettesParPlat[recette.id] ?? []} produits={donnees.produits}
                        onEnregistrer={validerRecette} onFermer={() => setRecette(null)} />
      )}
    </div>
  )
}
