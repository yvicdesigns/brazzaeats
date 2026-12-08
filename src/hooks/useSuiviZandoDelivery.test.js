import { describe, it, expect } from 'vitest'
import { jetonDeSuivi, statutSelonLivraison } from './useSuiviZandoDelivery'

describe('jetonDeSuivi', () => {
  it('extrait le jeton du lien de suivi Zando Delivery', () => {
    expect(jetonDeSuivi('https://suivi.zandodelivery.com/t/Ab_c-123')).toBe('Ab_c-123')
  })
  it('renvoie null sans lien ou avec un lien inattendu', () => {
    expect(jetonDeSuivi(null)).toBeNull()
    expect(jetonDeSuivi('https://exemple.com/autre')).toBeNull()
  })
})

describe('statutSelonLivraison', () => {
  it("laisse la cuisine décider tant que le livreur n'a pas pris la commande", () => {
    for (const e of ['SEARCHING_RIDER', 'RIDER_ASSIGNED', 'AT_PICKUP', undefined]) {
      expect(statutSelonLivraison(e)).toBeNull()
    }
  })
  it('passe en livraison dès la prise en charge, puis livrée', () => {
    for (const e of ['PICKED_UP', 'IN_TRANSIT', 'AT_DROPOFF']) expect(statutSelonLivraison(e)).toBe('en_livraison')
    expect(statutSelonLivraison('DELIVERED')).toBe('livrée')
    expect(statutSelonLivraison('CANCELLED')).toBe('annulée')
  })
})
