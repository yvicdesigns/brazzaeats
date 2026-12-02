import { describe, it, expect } from 'vitest'
import { montantsZandoDelivery } from '../../supabase/functions/_shared/zando-delivery-montants.ts'

describe('montants déclarés à Zando Delivery', () => {
  it('en espèces, le livreur encaisse exactement le total vu par le client, jamais la livraison deux fois', () => {
    // Repas 5 000 F + forfait 1 000 F affiché = 6 000 F ; course Zando réelle 1 300 F.
    const r = montantsZandoDelivery({ montantTotal: 6000, course: 1300, paiementEspeces: true })
    expect(r).toEqual({ marchandise: 4700, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: 6000, note: null })
    // Zando Delivery encaisse marchandise + course : c'est bien le total, pas 7 300 F.
    expect(r.marchandise + 1300).toBe(6000)
  })

  it('quand l’app affiche le vrai prix de la course, la marchandise est le prix du repas', () => {
    // Repas 5 000 F + course 2 400 F (Djiri) affichée au client = 7 400 F.
    expect(montantsZandoDelivery({ montantTotal: 7400, course: 2400, paiementEspeces: true }).marchandise).toBe(5000)
  })

  it('Mobile Money, ancienne app (tout envoyé au restaurant) : le livreur n’encaisse rien', () => {
    expect(montantsZandoDelivery({ montantTotal: 6000, course: 1300, paiementEspeces: false })).toEqual({ marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: 0, note: null })
  })

  it('Mobile Money avec course annoncée : le livreur encaisse la course seule, en espèces', () => {
    // Repas 5 000 F envoyé au restaurant par Mobile Money, course 1 300 F remise au livreur.
    expect(montantsZandoDelivery({ montantTotal: 6300, course: 1300, paiementEspeces: false, courseAnnonceeAuLivreur: 1300 }))
      .toEqual({ marchandise: null, encaisserCourse: true, courseAChargeDeZandofood: false, aEncaisser: 1300, note: null })
  })

  it('Mobile Money : si le prix de la course a changé depuis l’annonce, le restaurant est prévenu', () => {
    const r = montantsZandoDelivery({ montantTotal: 6300, course: 1500, paiementEspeces: false, courseAnnonceeAuLivreur: 1300 })
    expect(r.encaisserCourse).toBe(true)
    expect(r.aEncaisser).toBe(1500)
    expect(r.note).toContain('1500 F à remettre au livreur')
  })

  it('en espèces, la course annoncée au livreur est ignorée : il encaisse déjà tout', () => {
    expect(montantsZandoDelivery({ montantTotal: 6300, course: 1300, paiementEspeces: true, courseAnnonceeAuLivreur: 1300 }))
      .toEqual({ marchandise: 5000, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: 6300, note: null })
  })

  it('livraison offerte : le client ne paie que son repas', () => {
    const r = montantsZandoDelivery({ montantTotal: 5000, course: 1300, paiementEspeces: true })
    expect(r.aEncaisser).toBe(5000)
    expect(r.marchandise).toBe(3700)
  })

  it('total inférieur ou égal à la course : rien n’est encaissé et le restaurant est prévenu', () => {
    for (const total of [800, 1300]) {
      const r = montantsZandoDelivery({ montantTotal: total, course: 1300, paiementEspeces: true })
      expect(r.marchandise).toBeNull()
      expect(r.aEncaisser).toBe(0)
      expect(r.note).toContain('le livreur n\'encaisse rien')
      expect(r.courseAChargeDeZandofood).toBe(true)
    }
    expect(montantsZandoDelivery({ montantTotal: 0, course: 1300, paiementEspeces: true })).toEqual({ marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: 0, note: null })
  })

  it('Mobile Money et livraison offerte : le livreur n’encaisse rien, Zandofood doit la course', () => {
    expect(montantsZandoDelivery({ montantTotal: 5000, course: 1300, paiementEspeces: false, livraisonOfferte: true }))
      .toEqual({ marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: true, aEncaisser: 0, note: null })
  })

  it('livraison offerte payée en espèces : rien de plus n’est mis au compte de Zandofood (la course est prise sur les espèces)', () => {
    expect(montantsZandoDelivery({ montantTotal: 5000, course: 1300, paiementEspeces: true, livraisonOfferte: true }).courseAChargeDeZandofood).toBe(false)
  })

  it('Mobile Money, reste à payer inférieur à la course (solde utilisé) : l’app écrit 0, Zandofood doit la course', () => {
    expect(montantsZandoDelivery({ montantTotal: 6300, course: 1300, paiementEspeces: false, courseAnnonceeAuLivreur: 0 }))
      .toEqual({ marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: true, aEncaisser: 0, note: null })
    // Champ vide (ancienne app) : rien n'est mis au compte de Zandofood.
    expect(montantsZandoDelivery({ montantTotal: 6300, course: 1300, paiementEspeces: false, courseAnnonceeAuLivreur: null }).courseAChargeDeZandofood).toBe(false)
  })

  it('espèces et solde utilisé : le livreur ne réclame pas la part déjà réglée avec le solde', () => {
    // Repas 5 000 F + course 1 300 F = 6 300 F ; 2 000 F réglés avec le solde : il reste 4 300 F.
    const r = montantsZandoDelivery({ montantTotal: 6300, soldeUtilise: 2000, course: 1300, paiementEspeces: true })
    expect(r).toEqual({ marchandise: 3000, encaisserCourse: false, courseAChargeDeZandofood: false, aEncaisser: 4300, note: null })
  })

  it('espèces et tout réglé avec le solde : le livreur n’encaisse rien, Zandofood doit la course', () => {
    expect(montantsZandoDelivery({ montantTotal: 6300, soldeUtilise: 6300, course: 1300, paiementEspeces: true }))
      .toEqual({ marchandise: null, encaisserCourse: false, courseAChargeDeZandofood: true, aEncaisser: 0, note: null })
  })
})
