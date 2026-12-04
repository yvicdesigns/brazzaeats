import { describe, it, expect } from 'vitest'
import { duRestaurantPourCommande, versementsParRestaurant } from './versementRestaurant'

const base = { type: 'livraison', montant_total: 4500, frais_livraison: 1000, commission: 0 }

describe('duRestaurantPourCommande', () => {
  it('espèces + Zando Delivery : on doit les plats, pas la livraison', () => {
    const r = duRestaurantPourCommande({ ...base, mode_paiement: 'cash', zando_delivery_ref: 'ZD-1' })
    expect(r).toEqual({ plats: 3500, commission: 0, recuDirect: 0, du: 3500 })
  })

  it('Mobile Money en deux parties : le restaurant a déjà tout reçu', () => {
    const r = duRestaurantPourCommande({
      ...base, mode_paiement: 'mobile_money', zando_delivery_ref: 'ZD-1', frais_livraison_au_livreur: 1000,
    })
    expect(r.du).toBe(0)
    expect(r.recuDirect).toBe(3500)
  })

  it('espèces + solde : on doit toujours les plats entiers (le livreur a encaissé le reste)', () => {
    const r = duRestaurantPourCommande({
      ...base, mode_paiement: 'cash', zando_delivery_ref: 'ZD-1', solde_utilise: 2000,
    })
    expect(r.du).toBe(3500)
  })

  it('Mobile Money + solde : on doit seulement la part payée avec le solde', () => {
    const r = duRestaurantPourCommande({
      ...base, mode_paiement: 'mobile_money', zando_delivery_ref: 'ZD-1',
      solde_utilise: 2000, frais_livraison_au_livreur: 1000,
    })
    expect(r.recuDirect).toBe(1500)
    expect(r.du).toBe(2000)
  })

  it('Mobile Money, solde couvrant presque tout, course à la charge de Zandofood', () => {
    const r = duRestaurantPourCommande({
      ...base, mode_paiement: 'mobile_money', zando_delivery_ref: 'ZD-1',
      solde_utilise: 4000, frais_livraison_au_livreur: 0,
    })
    expect(r.recuDirect).toBe(500)
    expect(r.du).toBe(3000)
  })

  it('retrait sur place : payé directement au restaurant', () => {
    const r = duRestaurantPourCommande({ type: 'retrait', montant_total: 3500, frais_livraison: 0, mode_paiement: 'cash' })
    expect(r.du).toBe(0)
  })

  it('livreur hors Zando Delivery, espèces : le restaurant a reçu les plats', () => {
    const r = duRestaurantPourCommande({ ...base, mode_paiement: 'cash', zando_delivery_ref: null, solde_utilise: 2000 })
    expect(r.recuDirect).toBe(1500)
    expect(r.du).toBe(2000)
  })

  it('la commission se retire, y compris quand le restaurant a déjà tout reçu', () => {
    expect(duRestaurantPourCommande({ ...base, commission: 350, mode_paiement: 'cash', zando_delivery_ref: 'ZD-1' }).du).toBe(3150)
    expect(duRestaurantPourCommande({
      ...base, commission: 350, mode_paiement: 'mobile_money', zando_delivery_ref: 'ZD-1', frais_livraison_au_livreur: 1000,
    }).du).toBe(-350)
  })
})

describe('versementsParRestaurant', () => {
  it('additionne par restaurant et retient la période', () => {
    const r = versementsParRestaurant([
      { ...base, id: 'a', restaurant_id: 'r1', mode_paiement: 'cash', zando_delivery_ref: 'ZD-1', created_at: '2026-12-04T10:00:00Z' },
      { ...base, id: 'b', restaurant_id: 'r1', mode_paiement: 'mobile_money', zando_delivery_ref: 'ZD-2', frais_livraison_au_livreur: 1000, created_at: '2026-12-05T10:00:00Z' },
      { ...base, id: 'c', restaurant_id: 'r2', mode_paiement: 'cash', zando_delivery_ref: 'ZD-3', created_at: '2026-12-05T11:00:00Z' },
    ])
    expect(r.r1).toMatchObject({ plats: 7000, recuDirect: 3500, du: 3500, nbCommandes: 2, ids: ['a', 'b'], premierJour: '2026-12-04', dernierJour: '2026-12-05' })
    expect(r.r2.du).toBe(3500)
  })
})
