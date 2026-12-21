import { describe, it, expect } from 'vitest'
import { portionsDuPlat, enAlerte, listeDesCourses, consommationParJour, valeurDuStock, formatQuantite } from './stock'

const produits = {
  riz:    { id: 'riz',    nom: 'Riz',    unite: 'kg',    stock_actuel: 3,   actif: true },
  poulet: { id: 'poulet', nom: 'Poulet', unite: 'piece', stock_actuel: 4,   actif: true },
  huile:  { id: 'huile',  nom: 'Huile',  unite: 'l',     stock_actuel: 0.5, actif: false },
}

describe('portionsDuPlat', () => {
  it('prend le produit qui manquera en premier', () => {
    const r = portionsDuPlat([
      { produit_id: 'riz', quantite: 0.2 },    // 15 portions
      { produit_id: 'poulet', quantite: 1 },   // 4 portions
    ], produits)
    expect(r.possibles).toBe(4)
    expect(r.limitePar.nom).toBe('Poulet')
  })

  it('renvoie null sans recette', () => {
    expect(portionsDuPlat([], produits).possibles).toBeNull()
  })

  it('ignore les produits désactivés', () => {
    expect(portionsDuPlat([{ produit_id: 'huile', quantite: 0.1 }], produits).possibles).toBeNull()
  })

  it('ne se trompe pas sur les arrondis (0,6 / 0,2 = 3)', () => {
    const r = portionsDuPlat([{ produit_id: 'x', quantite: 0.2 }], { x: { stock_actuel: 0.6, actif: true } })
    expect(r.possibles).toBe(3)
  })

  it('0 quand un ingrédient est épuisé', () => {
    const r = portionsDuPlat([{ produit_id: 'x', quantite: 1 }], { x: { stock_actuel: 0, actif: true } })
    expect(r.possibles).toBe(0)
  })
})

describe('enAlerte', () => {
  it('vrai sous le seuil, faux sans seuil', () => {
    expect(enAlerte({ actif: true, seuil_alerte: 5, stock_actuel: 5 })).toBe(true)
    expect(enAlerte({ actif: true, seuil_alerte: 0, stock_actuel: 0 })).toBe(false)
  })
})

describe('listeDesCourses', () => {
  const maintenant = new Date('2026-12-21T12:00:00Z')
  const hier = '2026-12-20T12:00:00Z'

  it('propose de quoi tenir 7 jours au rythme des ventes', () => {
    // 14 kg vendus en 14 jours = 1 kg/jour ; reste 2 kg = 2 jours < 3
    const mouvements = [{ produit_id: 'riz', type: 'vente', quantite: -14, created_at: hier }]
    const l = listeDesCourses([{ id: 'riz', actif: true, stock_actuel: 2, seuil_alerte: 0 }], mouvements, maintenant)
    expect(l).toHaveLength(1)
    expect(l[0].aAcheter).toBeCloseTo(5)
  })

  it('les annulations réduisent la consommation', () => {
    const mouvements = [
      { produit_id: 'riz', type: 'vente', quantite: -14, created_at: hier },
      { produit_id: 'riz', type: 'annulation', quantite: 7, created_at: hier },
    ]
    expect(consommationParJour(mouvements, maintenant).riz).toBeCloseTo(0.5)
  })

  it('inclut un produit sous son seuil même sans ventes', () => {
    const l = listeDesCourses([{ id: 'x', actif: true, stock_actuel: 1, seuil_alerte: 4 }], [], maintenant)
    expect(l[0].aAcheter).toBe(7)
  })

  it('ignore un produit bien fourni', () => {
    const l = listeDesCourses([{ id: 'x', actif: true, stock_actuel: 50, seuil_alerte: 4 }], [], maintenant)
    expect(l).toHaveLength(0)
  })
})

describe('divers', () => {
  it('valeur du stock', () => {
    expect(valeurDuStock([{ actif: true, stock_actuel: 2, cout_unitaire: 1500 }, { actif: false, stock_actuel: 9, cout_unitaire: 10 }])).toBe(3000)
  })
  it('format des quantités', () => {
    expect(formatQuantite(2, 'kg')).toBe('2 kg')
    expect(formatQuantite(0.125, 'piece')).toBe('0,125 pièce')
  })
})
