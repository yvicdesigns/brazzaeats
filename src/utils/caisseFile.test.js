import { describe, it, expect, beforeEach, vi } from 'vitest'

// Stockage simulé (indépendant de l'environnement de test)
const memoire = new Map()
globalThis.localStorage = {
  getItem: (k) => (memoire.has(k) ? memoire.get(k) : null),
  setItem: (k, v) => memoire.set(k, String(v)),
  removeItem: (k) => memoire.delete(k),
  clear: () => memoire.clear(),
}

const file = await import('./caisseFile')

const vente = (id, resto = 'r1') => ({ id, restaurant_id: resto, lignes: [] })

describe('file des ventes de caisse', () => {
  beforeEach(() => { memoire.clear() })

  it('envoie la vente et la retire de la file', async () => {
    const envoyer = vi.fn().mockResolvedValue('ok')
    file.brancherEnvoyeur(envoyer)
    const res = await file.ajouterVente(vente('a'))
    expect(envoyer).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ envoyees: 1, restantes: 0 })
  })

  it('garde la vente en cas de coupure et la renvoie plus tard', async () => {
    file.brancherEnvoyeur(vi.fn().mockRejectedValue(new Error('Failed to fetch')))
    await file.ajouterVente(vente('a'))
    await file.ajouterVente(vente('b'))
    expect(file.ventesEnAttente().map(e => e.vente.id)).toEqual(['a', 'b'])
    expect(file.ventesEnAttente().every(e => e.statut === 'attente')).toBe(true)

    const envoyer = vi.fn().mockResolvedValue('ok')
    file.brancherEnvoyeur(envoyer)
    const res = await file.synchroniser()
    expect(res).toEqual({ envoyees: 2, restantes: 0 })
    expect(envoyer.mock.calls.map(c => c[0].id)).toEqual(['a', 'b'])
  })

  it("n'ajoute pas deux fois la même vente", async () => {
    file.brancherEnvoyeur(vi.fn().mockRejectedValue(new Error('network error')))
    await file.ajouterVente(vente('a'))
    await file.ajouterVente(vente('a'))
    expect(file.ventesEnAttente()).toHaveLength(1)
  })

  it('ne jette jamais une vente refusée : elle passe en erreur, les autres partent', async () => {
    file.brancherEnvoyeur(vi.fn().mockRejectedValue(new Error('network')))
    await file.ajouterVente(vente('a'))
    await file.ajouterVente(vente('b'))
    file.brancherEnvoyeur(vi.fn(async (v) => { if (v.id === 'a') throw new Error('Non autorisé') }))
    await file.synchroniser()
    const reste = file.ventesEnAttente()
    expect(reste).toHaveLength(1)
    expect(reste[0]).toMatchObject({ statut: 'erreur', erreur: 'Non autorisé' })

    file.brancherEnvoyeur(vi.fn().mockResolvedValue('ok'))
    await file.reessayerVente('a')
    expect(file.ventesEnAttente()).toHaveLength(0)
  })

  it('filtre par restaurant et permet d\'oublier une vente', async () => {
    file.brancherEnvoyeur(vi.fn().mockRejectedValue(new Error('timeout')))
    await file.ajouterVente(vente('a', 'r1'))
    await file.ajouterVente(vente('b', 'r2'))
    expect(file.ventesEnAttente('r2').map(e => e.vente.id)).toEqual(['b'])
    file.oublierVente('b')
    expect(file.ventesEnAttente().map(e => e.vente.id)).toEqual(['a'])
  })
})
