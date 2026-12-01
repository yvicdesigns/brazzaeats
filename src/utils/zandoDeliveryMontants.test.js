import { describe, it, expect } from 'vitest'
import { montantsZandoDelivery } from '../../supabase/functions/_shared/zando-delivery-montants.ts'

describe('montants déclarés à Zando Delivery', () => {
  it('en espèces, le livreur encaisse exactement le total vu par le client, jamais la livraison deux fois', () => {
    // Repas 5 000 F + forfait 1 000 F affiché = 6 000 F ; course Zando réelle 1 300 F.
    const r = montantsZandoDelivery({ montantTotal: 6000, course: 1300, paiementEspeces: true })
    expect(r).toEqual({ marchandise: 4700, aEncaisser: 6000, note: null })
    // Zando Delivery encaisse marchandise + course : c'est bien le total, pas 7 300 F.
    expect(r.marchandise + 1300).toBe(6000)
  })

  it('quand l’app affiche le vrai prix de la course, la marchandise est le prix du repas', () => {
    // Repas 5 000 F + course 2 400 F (Djiri) affichée au client = 7 400 F.
    expect(montantsZandoDelivery({ montantTotal: 7400, course: 2400, paiementEspeces: true }).marchandise).toBe(5000)
  })

  it('commande déjà payée (Mobile Money) : le livreur n’encaisse rien', () => {
    expect(montantsZandoDelivery({ montantTotal: 6000, course: 1300, paiementEspeces: false })).toEqual({ marchandise: null, aEncaisser: 0, note: null })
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
    }
    expect(montantsZandoDelivery({ montantTotal: 0, course: 1300, paiementEspeces: true })).toEqual({ marchandise: null, aEncaisser: 0, note: null })
  })
})
