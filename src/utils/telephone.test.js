import { describe, it, expect } from 'vitest'
import { normaliserTelephone } from './telephone'

describe('normaliserTelephone', () => {
  it('ajoute +242 à un numéro local à 9 chiffres', () => {
    expect(normaliserTelephone('069674648')).toBe('+242069674648')
    expect(normaliserTelephone('06 967 46 48')).toBe('+242069674648')
  })
  it('garde un numéro déjà complet', () => {
    expect(normaliserTelephone('+242069674648')).toBe('+242069674648')
    expect(normaliserTelephone('242069674648')).toBe('+242069674648')
    expect(normaliserTelephone('00242 06 967 46 48')).toBe('+242069674648')
  })
  it('laisse tel quel un format inconnu', () => {
    expect(normaliserTelephone('12345')).toBe('12345')
  })
})
