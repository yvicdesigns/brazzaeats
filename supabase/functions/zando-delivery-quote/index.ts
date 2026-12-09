// Edge Function — donne à l'app le prix réel de la livraison d'un restaurant livré par Zando
// Delivery, AVANT la commande, pour l'afficher au client à la place du forfait. Le prix dépend
// de la distance entre le restaurant et le client (devis Zando Delivery).
//
// Réponses (toujours HTTP 200, l'app décide quoi afficher) :
//   { mode: 'autre' }                              → restaurant non livré par Zando Delivery : forfait habituel
//   { mode: 'zando_delivery', frais, distanceKm, supplementDirect }  → prix de la course en FCFA ;
//        supplementDirect = prix de l'option « livraison directe » chez Zando Delivery, ou null
//   { mode: 'zando_delivery', indisponible: true, raison } → Zando Delivery ne livre pas à cette adresse
//   { mode: 'zando_delivery', erreur }             → prix momentanément indisponible : forfait habituel
//
// La clé d'API Zando Delivery reste côté serveur : l'app ne la voit jamais.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { positionClient } from '../_shared/zando-delivery-position.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ZANDO_DELIVERY_URL = Deno.env.get('ZANDO_DELIVERY_URL')
const ZANDO_DELIVERY_API_KEY = Deno.env.get('ZANDO_DELIVERY_API_KEY')
const ZANDO_DELIVERY_CITY_CODE = Deno.env.get('ZANDO_DELIVERY_CITY_CODE') ?? 'BZV'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const body = await req.json()
    const restaurantId = body.restaurant_id
    if (!restaurantId) return json({ error: 'restaurant_id manquant' }, 400)

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const [{ data: restaurant }, { data: platformSettings }] = await Promise.all([
      supabase.from('restaurants').select('latitude, longitude, mode_livraison').eq('id', restaurantId).single(),
      supabase.from('platform_settings').select('mode_livraison').eq('id', 1).single(),
    ])
    if (!restaurant) return json({ error: 'Restaurant introuvable' }, 404)

    // Même règle que zando-delivery-create : le réglage du restaurant a priorité sur celui de la plateforme.
    const modeEffectif = restaurant.mode_livraison || platformSettings?.mode_livraison || 'independants'
    if (modeEffectif !== 'zando_delivery' || !ZANDO_DELIVERY_URL || !ZANDO_DELIVERY_API_KEY) {
      return json({ mode: 'autre' })
    }
    if (!restaurant.latitude || !restaurant.longitude) {
      return json({ mode: 'zando_delivery', erreur: 'Position du restaurant manquante' })
    }

    const dropoff = positionClient({ latitude: body.latitude, longitude: body.longitude, quartier: body.quartier })
    if (!dropoff) return json({ mode: 'zando_delivery', erreur: 'Adresse du client incomplète' })

    const res = await fetch(`${ZANDO_DELIVERY_URL}/v1/quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ZANDO_DELIVERY_API_KEY}` },
      body: JSON.stringify({
        cityCode: ZANDO_DELIVERY_CITY_CODE,
        serviceCode: 'SEND',
        vehicleCode: 'MOTO',
        pickup: { lat: restaurant.latitude, lng: restaurant.longitude },
        dropoff: { lat: dropoff.latitude, lng: dropoff.longitude },
      }),
    })
    const quote = await res.json().catch(() => null)
    if (res.status === 422 && (quote?.code === 'OUT_OF_SERVICE_AREA' || quote?.code === 'EXCLUDED_ZONE')) {
      return json({ mode: 'zando_delivery', indisponible: true, raison: 'Zando Delivery ne livre pas encore à cette adresse.' })
    }
    const frais = Number(quote?.total?.amount)
    if (!res.ok || !Number.isFinite(frais)) {
      return json({ mode: 'zando_delivery', erreur: `Prix de la course indisponible (erreur ${res.status})` })
    }
    // Option « livraison directe » : le prix vient de Zando Delivery, l'app ne l'invente pas.
    const supplement = Number(quote?.directOption?.amount)
    return json({
      mode: 'zando_delivery',
      frais,
      distanceKm: quote.distanceKm ?? null,
      positionPrecise: dropoff.gps,
      supplementDirect: Number.isFinite(supplement) && supplement > 0 ? supplement : null,
    })
  } catch (err) {
    return json({ mode: 'zando_delivery', erreur: err instanceof Error ? err.message : String(err) })
  }
})
