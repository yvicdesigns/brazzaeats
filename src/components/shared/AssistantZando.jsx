import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircleQuestion, X, Send, ArrowRight } from 'lucide-react'
import { SUGGESTIONS } from '@/data/assistantConnaissances'
import { chercher, trouverParId, pourLeRole } from '@/utils/assistantRecherche'
import { contacterSupport } from '@/utils/whatsappMessage'
import { supabase } from '@/supabase/client'

const ACCUEIL = {
  client: "Bonjour ! Je suis l'assistant Zandofood. Posez votre question ou touchez un sujet :",
  restaurant: "Bonjour ! Je suis votre assistant Zandofood. Je vous aide à gérer commandes, menu, caisse et clients. Que voulez-vous faire ?",
  livreur: "Bonjour ! Je suis l'assistant Zandofood. Comment puis-je vous aider ?",
}

/**
 * Assistant d'aide sans IA : répond à partir d'une base de connaissances
 * vérifiée, propose des boutons vers les bons écrans, et passe la main à
 * l'équipe sur WhatsApp quand il ne sait pas.
 *
 * @param {'client'|'restaurant'|'livreur'} role
 * @param {string} [bottom] — position verticale du bouton (CSS)
 */
export default function AssistantZando({ role = 'client', bottom = 'calc(5rem + env(safe-area-inset-bottom))' }) {
  const navigate = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState('')
  const [messages, setMessages] = useState([])
  const finRef = useRef(null)

  const suggestions = (SUGGESTIONS[role] ?? SUGGESTIONS.client).map(trouverParId).filter(Boolean)

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, ouvert])

  function repondreAvec(entree, question) {
    setMessages((m) => [
      ...m,
      { de: 'moi', texte: question ?? entree.q },
      { de: 'assistant', entree },
    ])
  }

  function envoyer(e) {
    e?.preventDefault()
    const question = texte.trim()
    if (!question) return
    setTexte('')
    const trouves = chercher(question, role)
    if (trouves.length === 0) {
      setMessages((m) => [...m, { de: 'moi', texte: question }, { de: 'assistant', inconnu: true, question }])
      return
    }
    const [meilleur, ...autres] = trouves
    setMessages((m) => [
      ...m,
      { de: 'moi', texte: question },
      { de: 'assistant', entree: meilleur.entree, autres: autres.map((a) => a.entree), question },
    ])
  }

  function allerA(route) {
    setOuvert(false)
    navigate(route)
  }

  return (
    <>
      {!ouvert && (
        <button
          onClick={() => setOuvert(true)}
          className="fixed right-4 h-14 pl-4 pr-5 bg-brand-500 text-white rounded-full flex items-center gap-2
                     shadow-lg hover:bg-brand-600 active:scale-95 transition-all z-30 font-bold text-sm"
          style={{ bottom }}
          aria-label="Ouvrir l'assistant Zandofood"
        >
          <MessageCircleQuestion className="w-6 h-6" />
          Aide
        </button>
      )}

      {ouvert && (
        <div className="fixed inset-0 z-50 flex items-end md:items-end md:justify-end md:p-6 bg-black/30 md:bg-transparent"
             onClick={() => setOuvert(false)}>
          <div
            role="dialog"
            aria-label="Assistant Zandofood"
            className="w-full md:w-[400px] h-[85vh] md:h-[600px] bg-white rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* En-tête */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
              <span className="w-9 h-9 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center">
                <MessageCircleQuestion className="w-5 h-5" />
              </span>
              <span className="flex-1">
                <span className="block font-extrabold text-gray-900 text-[15px]">Assistant Zandofood</span>
                <span className="block text-xs text-gray-500">Réponses immédiates, 24h/24</span>
              </span>
              <button onClick={() => setOuvert(false)} className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center" aria-label="Fermer">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Conversation */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 bg-gray-50">
              <Bulle>{ACCUEIL[role] ?? ACCUEIL.client}</Bulle>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <Puce key={s.id} onClick={() => repondreAvec(s)}>{s.q}</Puce>
                ))}
              </div>

              {messages.map((m, i) => m.de === 'moi' ? (
                <div key={i} className="self-end max-w-[85%] bg-brand-500 text-white rounded-2xl rounded-br-md px-3.5 py-2.5 text-[15px]">
                  {m.texte}
                </div>
              ) : m.inconnu ? (
                <Bulle key={i}>
                  Je n'ai pas bien compris 🙏 Essayez avec d'autres mots, ou choisissez un sujet :
                  <span className="flex flex-wrap gap-2 mt-3">
                    {suggestions.slice(0, 4).map((s) => (
                      <Puce key={s.id} onClick={() => repondreAvec(s)}>{s.q}</Puce>
                    ))}
                  </span>
                  <span className="block mt-3 text-sm">Ou demandez directement à l'équipe :</span>
                  <BoutonWhatsApp sujet={m.question} />
                </Bulle>
              ) : (
                <Bulle key={i}>
                  <span className="block font-bold text-gray-900 mb-1">{m.entree.q}</span>
                  {m.entree.dynamique === 'nbRestaurants' && <NbRestaurants />}
                  <span className="whitespace-pre-line">{m.entree.r}</span>
                  {(m.entree.actions?.length > 0) && (
                    <span className="flex flex-wrap gap-2 mt-3">
                      {m.entree.actions.map((a) => (
                        <button key={a.route} onClick={() => allerA(a.route)}
                          className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-brand-50 text-brand-700 text-sm font-bold">
                          {a.label} <ArrowRight className="w-4 h-4" />
                        </button>
                      ))}
                    </span>
                  )}
                  {m.entree.support && <BoutonWhatsApp sujet={m.question ?? m.entree.q} />}
                  {m.autres?.length > 0 && (
                    <span className="block mt-3 pt-3 border-t border-gray-100">
                      <span className="block text-xs text-gray-500 mb-2">Vous cherchiez peut-être :</span>
                      <span className="flex flex-wrap gap-2">
                        {m.autres.filter((a) => pourLeRole(a, role)).map((a) => (
                          <Puce key={a.id} onClick={() => repondreAvec(a)}>{a.q}</Puce>
                        ))}
                      </span>
                    </span>
                  )}
                </Bulle>
              ))}
              <div ref={finRef} />
            </div>

            {/* Saisie */}
            <form onSubmit={envoyer} className="flex items-center gap-2 px-3 py-3 border-t border-gray-100 bg-white pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <input
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Écrivez votre question…"
                className="flex-1 h-12 px-4 rounded-2xl bg-gray-100 text-[16px] outline-none focus:ring-2 focus:ring-brand-500"
                aria-label="Votre question"
              />
              <button type="submit" disabled={!texte.trim()} aria-label="Envoyer"
                className="w-12 h-12 rounded-2xl bg-brand-500 text-white flex items-center justify-center disabled:opacity-40">
                <Send className="w-5 h-5" />
              </button>
            </form>
            <button onClick={() => contacterSupport('Assistant Zandofood')}
              className="text-center text-xs text-gray-500 pb-3 -mt-1 bg-white underline">
              Parler à une personne (WhatsApp)
            </button>
          </div>
        </div>
      )}
    </>
  )
}

function NbRestaurants() {
  const [nb, setNb] = useState(null)
  useEffect(() => {
    supabase.from('restaurants').select('id', { count: 'exact', head: true }).eq('statut', 'actif')
      .then(({ count }) => setNb(count ?? null))
  }, [])
  if (nb == null) return null
  return (
    <span className="block mb-1 font-semibold text-gray-900">
      {nb} restaurant{nb > 1 ? 's' : ''} sur Zandofood en ce moment.
    </span>
  )
}

function Bulle({ children }) {
  return (
    <div className="self-start max-w-[90%] bg-white border border-gray-100 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-[15px] text-gray-700 leading-relaxed shadow-sm">
      {children}
    </div>
  )
}

function Puce({ children, onClick }) {
  return (
    <button onClick={onClick}
      className="text-left px-3 py-2 rounded-xl bg-white border border-gray-200 text-sm font-semibold text-gray-800 hover:border-brand-500">
      {children}
    </button>
  )
}

function BoutonWhatsApp({ sujet }) {
  return (
    <button onClick={() => contacterSupport(sujet)}
      className="flex items-center justify-center gap-2 w-full h-10 mt-3 rounded-xl bg-green-500 text-white text-sm font-bold">
      Écrire à l'équipe sur WhatsApp
    </button>
  )
}
