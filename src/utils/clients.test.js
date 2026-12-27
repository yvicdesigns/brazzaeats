import { describe, it, expect } from 'vitest'
import {
  normaliserTel, formatTel, lienWhatsApp, statsParFiche, joursAvantAnniversaire,
  groupesDuClient, platsPreferes, depuisQuand, phraseCarte,
} from './clients'

const MAINTENANT = new Date('2026-12-26T12:00:00')
const ilYa = (j) => new Date(MAINTENANT.getTime() - j * 86400000).toISOString()

describe('téléphone', () => {
  it('normalise les numéros congolais', () => {
    expect(normaliserTel('+242 06 666 45 75')).toBe('066664575')
    expect(normaliserTel('00242066664575')).toBe('066664575')
    expect(normaliserTel('06 666 45 75')).toBe('066664575')
    expect(normaliserTel('')).toBeNull()
    expect(normaliserTel(null)).toBeNull()
  })
  it('affiche joliment', () => {
    expect(formatTel('066664575')).toBe('06 666 45 75')
  })
  it('construit le lien WhatsApp', () => {
    expect(lienWhatsApp('06 666 45 75', 'Bonjour')).toBe('https://wa.me/242066664575?text=Bonjour')
    expect(lienWhatsApp(null)).toBeNull()
  })
})

describe('statsParFiche', () => {
  const fiches = [
    { id: 'f1', client_id: 'c1', created_at: ilYa(100) },
    { id: 'f2', client_id: null, created_at: ilYa(5) },
    { id: 'f3', client_id: null, created_at: ilYa(1) },
  ]
  const commandes = [
    { client_id: 'c1', fiche_client_id: null, montant_total: 5000, created_at: ilYa(60) },
    { client_id: 'c1', fiche_client_id: null, montant_total: 3000, created_at: ilYa(40) },
    { client_id: 'comptoir', fiche_client_id: 'f2', montant_total: 2000, created_at: ilYa(2) },
    { client_id: 'inconnu', fiche_client_id: null, montant_total: 9999, created_at: ilYa(2) },
  ]
  const res = statsParFiche(fiches, commandes)

  it('relie par client_id et par fiche_client_id', () => {
    expect(res[0]).toMatchObject({ nbCommandes: 2, totalDepense: 8000, panierMoyen: 4000, premiere: ilYa(60), derniere: ilYa(40) })
    expect(res[1]).toMatchObject({ nbCommandes: 1, totalDepense: 2000 })
  })
  it('garde les clients sans commande', () => {
    expect(res[2]).toMatchObject({ nbCommandes: 0, totalDepense: 0, panierMoyen: 0, derniere: null })
  })
})

describe('anniversaire', () => {
  it('compte les jours restants, en passant à l\'année suivante', () => {
    expect(joursAvantAnniversaire('1990-12-26', MAINTENANT)).toBe(0)
    expect(joursAvantAnniversaire('1990-12-30', MAINTENANT)).toBe(4)
    expect(joursAvantAnniversaire('1990-01-02', MAINTENANT)).toBe(7)
    expect(joursAvantAnniversaire('1990-12-20', MAINTENANT)).toBe(359)
    expect(joursAvantAnniversaire(null, MAINTENANT)).toBeNull()
  })
})

describe('groupesDuClient', () => {
  it('classe le client', () => {
    expect(groupesDuClient({ nbCommandes: 5, recompenses_dispo: 1, premiere: ilYa(90), derniere: ilYa(45) }, MAINTENANT))
      .toEqual(['recompense', 'fideles', 'perdus'])
    expect(groupesDuClient({ nbCommandes: 1, recompenses_dispo: 0, premiere: ilYa(3), derniere: ilYa(3), anniversaire: '2000-12-28' }, MAINTENANT))
      .toEqual(['nouveaux', 'anniversaire'])
  })
  it('un client inscrit à la main sans commande est nouveau', () => {
    expect(groupesDuClient({ nbCommandes: 0, recompenses_dispo: 0, created_at: ilYa(1), derniere: null }, MAINTENANT))
      .toEqual(['nouveaux'])
  })
})

describe('platsPreferes', () => {
  it('additionne les quantités sur toutes les commandes', () => {
    const cmds = [
      { order_items: [{ quantite: 2, menu_item: { nom: 'Poulet braisé' } }, { quantite: 1, menu_item: { nom: 'Frites' } }] },
      { order_items: [{ quantite: 1, menu_item: { nom: 'Poulet braisé' } }, { quantite: 3, menu_item: { nom: 'Coca' } }] },
    ]
    expect(platsPreferes(cmds)).toEqual([
      { nom: 'Coca', quantite: 3 }, { nom: 'Poulet braisé', quantite: 3 }, { nom: 'Frites', quantite: 1 },
    ])
    expect(platsPreferes(cmds, 1)).toHaveLength(1)
  })
})

describe('textes', () => {
  it('depuisQuand', () => {
    expect(depuisQuand(ilYa(0), MAINTENANT)).toBe("Aujourd'hui")
    expect(depuisQuand(ilYa(1), MAINTENANT)).toBe('Hier')
    expect(depuisQuand(ilYa(10), MAINTENANT)).toBe('Il y a 10 jours')
    expect(depuisQuand(ilYa(65), MAINTENANT)).toBe('Il y a 2 mois')
    expect(depuisQuand(null)).toBe('—')
  })
  it('phraseCarte', () => {
    expect(phraseCarte(3, 10, '1 plat offert')).toBe('Encore 7 commandes pour : 1 plat offert')
    expect(phraseCarte(9, 10, '1 plat offert')).toBe('Encore 1 commande pour : 1 plat offert')
    expect(phraseCarte(10, 10, '1 plat offert')).toBe('Récompense gagnée : 1 plat offert')
  })
})
