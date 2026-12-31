import { describe, it, expect } from 'vitest'
import { chercher } from './assistantRecherche'
import { CONNAISSANCES } from '@/data/assistantConnaissances'

const cas = [
  ['client', 'combien coute la livraison', 'livraison-prix'],
  ['client', 'comment je paye avec momo', 'payer'],
  ['client', 'ma commande est ou ?', 'suivre'],
  ['client', 'je veux annuler', 'annuler'],
  ['client', "j'ai oublié mon mot de passe", 'mot-de-passe'],
  ['client', 'identifiant incorrect', 'connexion-numero'],
  ['client', 'je recois pas les notifications', 'notif'],
  ['client', 'code promo', 'promo'],
  ['client', 'cest quoi malewa', 'street-food'],
  ['restaurant', 'comment ajouter un plat', 'r-plat'],
  ['restaurant', 'fermer la caisse', 'r-fermer-caisse'],
  ['restaurant', 'mettre en pause', 'r-pause'],
  ['restaurant', 'position gps', 'r-gps'],
  ['restaurant', 'carte de fidélité', 'r-fidelite'],
  ['restaurant', 'petit et grand prix', 'r-variantes'],
  ['restaurant', 'qr code', 'r-qr'],
  ['restaurant', 'combien ça coute', 'r-cout'],
  ['restaurant', 'verifier paiement mobile money', 'r-preuve'],
]

describe('assistant sans IA', () => {
  it.each(cas)('%s : « %s » → %s', (role, q, id) => {
    expect(chercher(q, role)[0]?.entree.id).toBe(id)
  })
  it('ne répond rien au charabia', () => {
    expect(chercher('xyzzy blorp', 'client')).toEqual([])
  })
  it('ne parle jamais de commission ni de prix fixe de livraison', () => {
    for (const e of CONNAISSANCES) {
      expect(e.r.toLowerCase()).not.toMatch(/commission/)
      expect(e.r).not.toMatch(/1 ?000 ?(f|fcfa)/i)
    }
  })
  it('ids uniques', () => {
    const ids = CONNAISSANCES.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
