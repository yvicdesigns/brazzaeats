// Centres des quartiers et résolution de la position du client, partagés par les fonctions
// zando-delivery-create et zando-delivery-quote (même position = même prix de course).

// Centre de chaque quartier (copie de QUARTIER_CENTRES, src/utils/constants.js) : utilisé
// quand le client n'a pas partagé sa position GPS. Le livreur appelle le client pour la fin.
export const QUARTIER_CENTRES: Record<string, { lat: number; lng: number }> = {
  'Makélékélé':         { lat: -4.2915008, lng: 15.2338680 },
  'Bacongo':            { lat: -4.2935218, lng: 15.2620062 },
  'Nganga-Lingolo':     { lat: -4.2712506, lng: 15.1435350 },
  'Moungali':           { lat: -4.2433802, lng: 15.2669867 },
  'Ouenzé':             { lat: -4.2436991, lng: 15.2840585 },
  'Poto-Poto':          { lat: -4.2726398, lng: 15.2775717 },
  'Chaminade':          { lat: -4.2687523, lng: 15.2712415 },
  'Plateau des 15 ans': { lat: -4.2594572, lng: 15.2627400 },
  'Talangaï':           { lat: -4.2223134, lng: 15.2953989 },
  'Mikalou':            { lat: -4.2039400, lng: 15.2682363 },
  'Mfilou':             { lat: -4.2177160, lng: 15.2188006 },
  'Nkombo':             { lat: -4.1918608, lng: 15.2467040 },
  'Djiri':              { lat: -4.1604818, lng: 15.2742446 },
  'Madibou':            { lat: -4.3120598, lng: 15.1837685 },
  'Centre-ville':       { lat: -4.2749795, lng: 15.2648018 },
  'La Glacière':        { lat: -4.2927714, lng: 15.2696026 },
  'Bifouiti':           { lat: -4.3011866, lng: 15.2284879 },
}

export interface AdresseLivraison {
  latitude?: number
  longitude?: number
  quartier?: string
  rue?: string
  indication?: string
}

/** Position du client : GPS s'il a utilisé « Ma position », sinon le centre de son quartier. */
export function positionClient(adresse: AdresseLivraison | null | undefined): { latitude: number; longitude: number; gps: boolean } | null {
  const a = adresse ?? {}
  if (typeof a.latitude === 'number' && typeof a.longitude === 'number') return { latitude: a.latitude, longitude: a.longitude, gps: true }
  const centre = QUARTIER_CENTRES[a.quartier as string]
  return centre ? { latitude: centre.lat, longitude: centre.lng, gps: false } : null
}
