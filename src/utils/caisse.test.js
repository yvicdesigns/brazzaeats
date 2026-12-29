import { describe, it, expect } from 'vitest'
import {
  prixArticle, ajouterAuTicket, changerQuantite, offrirUn, totauxTicket, monnaieARendre,
  montantsRapides, especesAttendues, chiffresVentes, nouvelId, numeroTicket, cleLigne,
} from './caisse'

const poulet = { id: 'p', nom: 'Poulet', prix: 5000, variantes: null }
const carpe  = { id: 'c', nom: 'Carpe', prix: 12000, variantes: [{ nom: 'Petit', prix: 12000 }, { nom: 'Grand', prix: 15000 }] }

describe('ticket', () => {
  it('prix selon la taille', () => {
    expect(prixArticle(carpe, 'Grand')).toBe(15000)
    expect(prixArticle(carpe, 'Inconnu')).toBe(12000)
    expect(prixArticle(poulet)).toBe(5000)
  })

  it('ajoute, regroupe et sépare les tailles', () => {
    let t = ajouterAuTicket([], poulet)
    t = ajouterAuTicket(t, poulet)
    t = ajouterAuTicket(t, carpe, 'Grand')
    t = ajouterAuTicket(t, carpe, 'Petit')
    expect(t).toHaveLength(3)
    expect(t[0].quantite).toBe(2)
    expect(t.map(l => l.prix)).toEqual([5000, 15000, 12000])
  })

  it('retire une ligne arrivée à 0', () => {
    const t = ajouterAuTicket([], poulet)
    expect(changerQuantite(t, cleLigne('p', null), -1)).toEqual([])
  })

  it('offre une unité sur une ligne à part', () => {
    let t = ajouterAuTicket(ajouterAuTicket([], poulet), poulet)
    t = offrirUn(t, cleLigne('p', null))
    expect(t).toHaveLength(2)
    expect(t.find(l => !l.offert).quantite).toBe(1)
    expect(t.find(l => l.offert).quantite).toBe(1)
    t = offrirUn(t, cleLigne('p', null))
    expect(t).toHaveLength(1)
    expect(t[0]).toMatchObject({ offert: true, quantite: 2 })
    expect(totauxTicket(t)).toMatchObject({ sousTotal: 0, valeurOfferte: 10000, nbArticles: 2 })
  })

  it('remise en montant ou en pourcentage, jamais plus que le ticket', () => {
    const t = ajouterAuTicket(ajouterAuTicket([], poulet), carpe, 'Grand') // 20 000
    expect(totauxTicket(t)).toMatchObject({ sousTotal: 20000, montantRemise: 0, total: 20000 })
    expect(totauxTicket(t, { type: 'montant', valeur: 1500 }).total).toBe(18500)
    expect(totauxTicket(t, { type: 'pourcent', valeur: 10 }).total).toBe(18000)
    expect(totauxTicket(t, { type: 'montant', valeur: 99999 }).total).toBe(0)
    expect(totauxTicket(t, { type: 'pourcent', valeur: 150 }).total).toBe(0)
  })
})

describe('encaissement', () => {
  it('monnaie à rendre', () => {
    expect(monnaieARendre(7500, 10000)).toBe(2500)
    expect(monnaieARendre(7500, 7500)).toBe(0)
    expect(monnaieARendre(7500, 5000)).toBeNull()
  })

  it('montants rapides', () => {
    expect(montantsRapides(7300)).toEqual([7300, 7500, 8000, 10000])
    expect(montantsRapides(5000)).toEqual([5000, 10000])
    expect(montantsRapides(25000)).toEqual([25000, 30000])
    expect(montantsRapides(0)).toEqual([])
  })

  it('espèces attendues dans le tiroir', () => {
    expect(especesAttendues({ fondDepart: 10000, totalEspeces: 45000, entrees: 2000, sorties: 5000 })).toBe(52000)
  })

  it('chiffres des ventes, sans les annulées', () => {
    const v = [
      { statut: 'livrée', mode_paiement: 'cash', montant_total: 5000 },
      { statut: 'acceptée', mode_paiement: 'mobile_money', montant_total: 3000 },
      { statut: 'annulée', mode_paiement: 'cash', montant_total: 9000 },
    ]
    expect(chiffresVentes(v)).toEqual({ nbVentes: 2, nbAnnulees: 1, totalVentes: 8000, totalEspeces: 5000, totalMobileMoney: 3000 })
  })

  it('identifiants', () => {
    const a = nouvelId()
    expect(a).toMatch(/^[0-9a-f-]{36}$/)
    expect(nouvelId()).not.toBe(a)
    expect(numeroTicket('abcdef12-3456')).toBe('ABCDEF')
  })
})
