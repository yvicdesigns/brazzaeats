// Format unique des numéros congolais : +242 suivi des 9 chiffres.
// La page de connexion ajoute toujours +242 : un compte créé avec « 06… »
// (sans indicatif) recevait un identifiant interne différent et sa connexion
// échouait avec « mot de passe incorrect ».
export function normaliserTelephone(telephone) {
  const brut = String(telephone ?? '').trim()
  const chiffres = brut.replace(/\D/g, '').replace(/^00(?=242)/, '')
  if (chiffres.length === 9) return `+242${chiffres}`
  if (chiffres.length === 12 && chiffres.startsWith('242')) return `+${chiffres}`
  return brut
}
