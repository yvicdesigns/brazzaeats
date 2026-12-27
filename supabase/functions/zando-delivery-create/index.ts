// Edge Function — crée une livraison sur Zando Delivery pour une commande Zandofood.
// Appelée en interne par le trigger Postgres orders_realtime_status_trigger (via pg_net),
// quand une commande passe à "prête". Le mode effectif (restaurants.mode_livraison si défini,
// sinon platform_settings.mode_livraison) est revérifié ici, pas seulement côté trigger — la
// fonction ne fait rien si ce n'est pas "zando_delivery" pour ce restaurant précis.
// Peut aussi être relancée par le restaurant (bouton « Réessayer » sur la commande) : on
// vérifie alors qu'il est bien propriétaire du restaurant. Toute erreur est enregistrée
// dans orders.zando_delivery_erreur pour être visible côté restaurant — plus d'échec muet.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { positionClient } from '../_shared/zando-delivery-position.ts'
import { montantsZandoDelivery } from '../_shared/zando-delivery-montants.ts'
import { aPayerAuRestaurantParLeLivreur } from '../_shared/versement-restaurant.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
// Renseignés une fois Zando Delivery hébergé — tant qu'absents, la fonction ne fait rien
// (échec silencieux, sans jamais bloquer la commande côté Zandofood).
const ZANDO_DELIVERY_URL = Deno.env.get('ZANDO_DELIVERY_URL')
const ZANDO_DELIVERY_API_KEY = Deno.env.get('ZANDO_DELIVERY_API_KEY')
// Id du marchand "Zandofood" tel que créé côté Zando Delivery (Control Center) — distinct de
// la clé d'API, nécessaire pour l'encaissement à la livraison (COD).
const ZANDO_DELIVERY_MERCHANT_ID = Deno.env.get('ZANDO_DELIVERY_MERCHANT_ID')
const ZANDO_DELIVERY_CITY_CODE = Deno.env.get('ZANDO_DELIVERY_CITY_CODE') ?? 'BZV'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } })
}

// Rôle du jeton déjà vérifié par la passerelle (verify_jwt) : service_role = trigger interne
function roleDuJeton(req: Request): string | null {
  try {
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
    const charge = JSON.parse(atob(jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return charge.role ?? null
  } catch {
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (!ZANDO_DELIVERY_URL || !ZANDO_DELIVERY_API_KEY) {
    return json({ skipped: 'ZANDO_DELIVERY_URL / ZANDO_DELIVERY_API_KEY non configurés' })
  }

  // deno-lint-ignore no-explicit-any
  let supabase: any = null
  let orderIdPourErreur: string | null = null
  // Enregistre la raison d'un échec sur la commande (visible côté restaurant)
  const echec = async (message: string, status = 200) => {
    if (supabase && orderIdPourErreur) {
      await supabase.from('orders').update({ zando_delivery_erreur: message }).eq('id', orderIdPourErreur)
    }
    return json({ error: message }, status)
  }

  try {
    const body = await req.json()
    // Accepte soit un appel direct { order_id }, soit le format natif d'un
    // Database Webhook Supabase ({ type, table, record, old_record, schema }) —
    // configurable depuis le tableau de bord (Database > Webhooks) sans SQL à écrire.
    const order_id = body.order_id ?? body.record?.id
    if (!order_id) return json({ error: 'order_id manquant' }, 400)

    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('id, statut, type, adresse_livraison, client_id, restaurant_id, montant_total, solde_utilise, frais_livraison, mode_paiement, frais_livraison_au_livreur, commission, zando_delivery_ref, livraison_directe')
      .eq('id', order_id)
      .single()
    if (orderErr || !order) return json({ error: 'Commande introuvable' }, 404)

    // Appel depuis l'app (bouton « Réessayer ») : réservé au restaurant de la commande ou à l'admin
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
    if (jeton !== SUPABASE_SERVICE_ROLE_KEY && roleDuJeton(req) !== 'service_role') {
      const { data: { user } } = await supabase.auth.getUser(jeton)
      if (!user) return json({ error: 'Non autorisé' }, 401)
      const [{ data: resto }, { data: profil }] = await Promise.all([
        supabase.from('restaurants').select('owner_id').eq('id', order.restaurant_id).single(),
        supabase.from('profiles').select('role').eq('id', user.id).single(),
      ])
      if (resto?.owner_id !== user.id && profil?.role !== 'admin') return json({ error: 'Non autorisé' }, 403)
    }
    orderIdPourErreur = order.id
    if (order.type !== 'livraison') return json({ skipped: 'Commande sans livraison (retrait/comptoir) — pas besoin de Zando Delivery' })
    if (order.zando_delivery_ref) return json({ skipped: 'Livraison déjà créée pour cette commande' })

    // Commande arrivée mais pas encore prête (décision du 27 décembre 2026) : Zando Delivery est
    // seulement PRÉVENU, pour que le livreur puisse déjà s'approcher du restaurant. Le quartier
    // seul est transmis, rien du client. La livraison reste créée plus bas, quand la commande est
    // prête. Un refus de Zando n'est jamais noté sur la commande et ne bloque rien.
    const AVANT_PRETE = ['en_attente', 'acceptée', 'en_préparation']
    const ABANDONNEE = ['annulée', 'refusée']
    if (AVANT_PRETE.includes(order.statut) || ABANDONNEE.includes(order.statut)) {
      const [{ data: resto }, { data: reglages }] = await Promise.all([
        supabase.from('restaurants').select('mode_livraison').eq('id', order.restaurant_id).single(),
        supabase.from('platform_settings').select('mode_livraison').eq('id', 1).single(),
      ])
      if ((resto?.mode_livraison || reglages?.mode_livraison || 'independants') !== 'zando_delivery') {
        return json({ skipped: 'Ce restaurant ne livre pas avec Zando Delivery' })
      }
      const entetes = { 'Content-Type': 'application/json', Authorization: `Bearer ${ZANDO_DELIVERY_API_KEY}` }
      const abandon = ABANDONNEE.includes(order.statut)
      const quartier = String(order.adresse_livraison?.quartier ?? '').trim().slice(0, 60)
      const reponse = await fetch(
        abandon ? `${ZANDO_DELIVERY_URL}/v1/partner/heads-ups/${encodeURIComponent(order.id)}/cancel` : `${ZANDO_DELIVERY_URL}/v1/partner/heads-ups`,
        {
          method: 'POST',
          headers: entetes,
          signal: AbortSignal.timeout(10_000),
          ...(abandon ? {} : { body: JSON.stringify({ externalRef: order.id, ...(quartier ? { area: quartier } : {}) }) }),
        },
      ).catch(() => null)
      return json(reponse?.ok ? { ok: true, [abandon ? 'annonce_retiree' : 'annoncee']: true } : { skipped: `Annonce non reçue par Zando Delivery (${reponse?.status ?? 'sans réponse'})` })
    }

    // Position du client : GPS s'il a utilisé « Ma position » au checkout, sinon le centre
    // de son quartier (le livreur l'appellera pour les derniers mètres).
    const adresse = order.adresse_livraison ?? {}
    const dropoff = positionClient(adresse)
    if (!dropoff) {
      return await echec('Adresse du client introuvable (ni position GPS, ni quartier reconnu)')
    }
    const gpsClient = dropoff.gps
    const texteAdresse = [
      adresse.rue, adresse.quartier, adresse.indication,
      gpsClient ? null : 'Position approximative (centre du quartier) — appeler le client',
    ].filter(Boolean).join(', ') || 'Adresse client'

    const [{ data: restaurant }, { data: client }, { data: platformSettings }] = await Promise.all([
      supabase.from('restaurants').select('nom, adresse, latitude, longitude, owner_id, mode_livraison').eq('id', order.restaurant_id).single(),
      supabase.from('profiles').select('nom, telephone').eq('id', order.client_id).single(),
      supabase.from('platform_settings').select('mode_livraison').eq('id', 1).single(),
    ])

    // Le restaurant peut surcharger le réglage plateforme (un seul restaurant migré à la
    // fois le temps du test, voir docs/plan Zando Delivery) — sa valeur a priorité.
    const modeEffectif = restaurant?.mode_livraison || platformSettings?.mode_livraison || 'independants'
    if (modeEffectif !== 'zando_delivery') {
      return json({ skipped: `Mode de livraison effectif = "${modeEffectif}", pas "zando_delivery" — commande ignorée` })
    }
    if (!restaurant?.latitude || !restaurant?.longitude) {
      return await echec('Position du restaurant manquante — à renseigner par l\'admin')
    }
    const { data: restaurantOwner } = restaurant.owner_id
      ? await supabase.from('profiles').select('telephone').eq('id', restaurant.owner_id).single()
      : { data: null }

    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ZANDO_DELIVERY_API_KEY}` }

    const quoteRes = await fetch(`${ZANDO_DELIVERY_URL}/v1/quotes`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        cityCode: ZANDO_DELIVERY_CITY_CODE,
        serviceCode: 'SEND',
        vehicleCode: 'MOTO',
        pickup: { lat: restaurant.latitude, lng: restaurant.longitude },
        dropoff: { lat: dropoff.latitude, lng: dropoff.longitude },
        // Livraison directe choisie (et payée) par le client : le livreur ne portera que cette
        // commande. Le supplément est déjà dans frais_livraison, donc dans le total du client.
        ...(order.livraison_directe ? { direct: true } : {}),
      }),
    })
    if (!quoteRes.ok) return await echec(`Zando Delivery a refusé le devis (erreur ${quoteRes.status})`, 502)
    const quote = await quoteRes.json()
    const course = Number(quote?.total?.amount)
    if (!Number.isFinite(course)) return await echec('Zando Delivery n\'a pas donné le prix de la course', 502)
    const especes = order.mode_paiement === 'cash'
    if (especes && !ZANDO_DELIVERY_MERCHANT_ID) {
      return await echec('ZANDO_DELIVERY_MERCHANT_ID non configuré : encaissement à la livraison impossible', 500)
    }
    const montants = montantsZandoDelivery({
      montantTotal: order.montant_total ?? 0,
      soldeUtilise: order.solde_utilise,
      course,
      paiementEspeces: especes,
      courseAnnonceeAuLivreur: order.frais_livraison_au_livreur,
      livraisonOfferte: (order.frais_livraison ?? 0) === 0,
    })

    // Zandofood ne garde pas l'argent des restaurants : ce que le restaurant n'a pas reçu du
    // client (commande en espèces, part réglée avec le solde), le livreur le lui remet en
    // espèces en prenant la commande. La consigne s'affiche dans son application.
    const aPayerAuRestaurant = aPayerAuRestaurantParLeLivreur(order)

    const deliveryRes = await fetch(`${ZANDO_DELIVERY_URL}/v1/deliveries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        quoteId: quote.id,
        feePayer: 'DESTINATAIRE',
        feeMoment: 'LIVRAISON',
        externalRef: order.id,
        pickup: {
          lat: restaurant.latitude,
          lng: restaurant.longitude,
          addressText: restaurant.adresse ?? restaurant.nom,
          ...(aPayerAuRestaurant > 0
            ? { instructionsPublic: `Appelez d'abord le client${client?.telephone ? ` au ${client.telephone}` : ''} (son numéro ne s'affiche dans l'application qu'après la collecte). S'il ne répond pas, ne payez pas et ne prenez pas la commande. S'il confirme, payez ${aPayerAuRestaurant} F en espèces au restaurant avant de prendre la commande (prix du repas).` }
            : {}),
          contactName: restaurant.nom,
          contactPhone: restaurantOwner?.telephone ?? '+242000000000',
        },
        dropoff: {
          lat: dropoff.latitude,
          lng: dropoff.longitude,
          addressText: texteAdresse,
          contactName: client?.nom ?? 'Client Zandofood',
          contactPhone: client?.telephone ?? '+242000000000',
        },
        // Encaissement à la livraison : seulement si le client paie en espèces. Le livreur Zando
        // encaisse « marchandise + course » ; on déclare donc comme marchandise le total de la
        // commande moins la course, pour que le client paie exactement le total affiché par
        // Zandofood — jamais la livraison deux fois (voir _shared/zando-delivery-montants.ts).
        // Montants en FCFA entiers, pas de ×100 (le XAF n'a pas de sous-unité).
        ...(montants.marchandise !== null
          ? { cod: { merchantId: ZANDO_DELIVERY_MERCHANT_ID, goodsAmountMinor: montants.marchandise } }
          : {}),
        // Commande payée par Mobile Money : le repas est allé au restaurant, le client remet la
        // course en espèces au livreur Zando (annoncé au client avant la commande).
        ...(montants.encaisserCourse ? { collectFeeAtDelivery: true } : {}),
        // Livraison offerte et commande déjà payée : personne ne paie le livreur, Zandofood doit
        // la course à Zando Delivery (déduite de son prochain reversement).
        ...(montants.courseAChargeDeZandofood ? { billFeeToMerchant: true } : {}),
        // Ce que le livreur paie en espèces au restaurant en prenant la commande : Zando Delivery
        // l'affiche au livreur et le compte dans ses comptes du soir (caisse de départ).
        ...(aPayerAuRestaurant > 0 ? { pickupAdvance: { amountMinor: aPayerAuRestaurant } } : {}),
      }),
    })
    if (!deliveryRes.ok) return await echec(`Zando Delivery a refusé la livraison (erreur ${deliveryRes.status})`, 502)
    const delivery = await deliveryRes.json()

    // Zando Delivery ne génère le lien de suivi public qu'une fois un livreur affecté (pas à la
    // création) — zando_delivery_tracking_url sera renseigné plus tard par le webhook, quand
    // Zando Delivery l'exposera dans son payload (à faire côté Zando Delivery).
    // La note éventuelle (cas inhabituel d'encaissement) est montrée au restaurant sur la commande.
    // Le code de collecte est celui que le livreur doit saisir au comptoir : le restaurant le lui donne.
    await supabase.from('orders').update({
      zando_delivery_ref: delivery.ref,
      zando_delivery_erreur: montants.note,
      zando_delivery_code_collecte: delivery.pickupProof?.code ?? null,
      paye_par_livreur: aPayerAuRestaurant,
      // Page de suivi Zando Delivery du client : elle affiche son code de réception, que le
      // livreur doit saisir à la porte.
      ...(delivery.tracking?.url ? { zando_delivery_tracking_url: delivery.tracking.url } : {}),
    }).eq('id', order.id)

    return json({ data: delivery })
  } catch (err) {
    return await echec(`Zando Delivery injoignable : ${err instanceof Error ? err.message : String(err)}`, 500)
  }
})
