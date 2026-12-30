import { supabase } from '@/supabase/client'
import { incrementPromoUsage, incrementPlatformPromoUsage } from '@/services/promotionService'

/**
 * Upload la capture d'écran de confirmation SMS Mobile Money du client
 * et retourne son URL publique — preuve que l'argent a bien été envoyé,
 * à vérifier par le restaurant avant d'accepter la commande.
 */
export async function uploadPaymentProof(file, clientId) {
  try {
    const ext    = file.name.split('.').pop().toLowerCase()
    const chemin = `${clientId}/${Date.now()}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(chemin, file, { upsert: true, contentType: file.type })
    if (uploadError) throw uploadError

    const { data: { publicUrl } } = supabase.storage
      .from('payment-proofs')
      .getPublicUrl(chemin)

    return { url: publicUrl, error: null }
  } catch (err) {
    return { url: null, error: err.message }
  }
}

/**
 * Prix réel de la livraison pour un restaurant livré par Zando Delivery : il dépend de la distance
 * entre le restaurant et le client. Renvoie `{ forfait: true }` seulement quand le restaurant n'est
 * pas livré par Zando Delivery (le forfait habituel s'applique alors). Si le prix de Zando Delivery
 * n'a pas pu être obtenu, renvoie `{ erreur }` : on ne retombe jamais sur un forfait à sa place.
 *
 * `supplementDirect` : prix de l'option « livraison directe » (le livreur ne transporte que cette
 * commande), donné par Zando Delivery ; null quand l'option n'est pas vendue.
 *
 * @returns {Promise<null | { forfait: true } | { erreur: string } | { frais: number, distanceKm: number|null, supplementDirect: number|null } | { indisponible: true, raison: string }>}
 */
const ERREUR_PRIX_LIVRAISON = 'Impossible de calculer le prix de la livraison pour le moment.'

export async function getFraisZandoDelivery(restaurantId, { position = null, quartier = null } = {}) {
  if (!restaurantId || (!position && !quartier)) return null
  try {
    const { data, error } = await supabase.functions.invoke('zando-delivery-quote', {
      body: {
        restaurant_id: restaurantId,
        ...(position ? { latitude: position.latitude, longitude: position.longitude } : {}),
        ...(quartier ? { quartier } : {}),
      },
    })
    if (error) return { erreur: ERREUR_PRIX_LIVRAISON }
    if (data?.mode === 'autre') return { forfait: true }
    if (data?.mode !== 'zando_delivery') return { erreur: ERREUR_PRIX_LIVRAISON }
    if (data.indisponible) return { indisponible: true, raison: data.raison ?? 'Livraison indisponible à cette adresse.' }
    if (typeof data.frais !== 'number') return { erreur: ERREUR_PRIX_LIVRAISON }
    return {
      frais: data.frais,
      distanceKm: data.distanceKm ?? null,
      supplementDirect: typeof data.supplementDirect === 'number' && data.supplementDirect > 0 ? data.supplementDirect : null,
    }
  } catch {
    return { erreur: ERREUR_PRIX_LIVRAISON }
  }
}

/**
 * Crée une commande complète avec ses lignes.
 * Effectue deux insertions séquentielles (orders → order_items).
 * En cas d'échec de la 2ème, la commande est supprimée (rollback manuel).
 *
 * @param {{ clientId, restaurantId, items, type, modePaiement,
 *           adresseLivraison, notes, fraisLivraison, remise, statutInitial }} params
 */
export async function createOrder({
  clientId,
  restaurantId,
  items = [],           // [{ menu_item_id, nom, quantite, prix_unitaire }]
  type            = 'livraison',
  modePaiement    = 'cash',
  operateurPaiement = null,
  preuvePaiementUrl = null,
  adresseLivraison = null,
  notes           = null,
  fraisLivraison  = 1000,
  livraisonDirecte = false, // Zando Delivery : option payante, supplément déjà compris dans fraisLivraison
  fraisLivraisonAuLivreur = null, // Zando Delivery + Mobile Money : part de la livraison remise en espèces au livreur (0 = rien)
  remise          = 0,
  soldeUtilise    = 0,  // montant du solde Zandofood utilisé
  promoId         = null,
  promoNbActuel   = 0,
  promoSource     = 'restaurant', // 'restaurant' | 'platform'
  promoCode       = null,
  livraisonGratuite = false,
  statutInitial   = 'en_attente',
  ficheClientId   = null, // vente comptoir : fiche du client (carte de fidélité)
}) {
  try {
    // 1. Récupérer le taux de commission du restaurant
    const { data: resto } = await supabase
      .from('restaurants')
      .select('commission_rate')
      .eq('id', restaurantId)
      .single()

    const commissionRate = resto?.commission_rate ?? 0
    const sousTotal      = items.reduce((acc, i) => acc + i.prix_unitaire * i.quantite, 0)
    const fraisReels     = type === 'retrait' ? 0 : (livraisonGratuite ? 0 : fraisLivraison)
    const montantTotal   = Math.max(0, sousTotal - remise) + fraisReels
    const commission     = Math.round(sousTotal * commissionRate / 100)

    // 2. Insérer la commande
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        client_id:         clientId,
        restaurant_id:     restaurantId,
        type,
        statut:            statutInitial,
        montant_total:     montantTotal,
        frais_livraison:   fraisReels,
        commission,
        mode_paiement:     modePaiement,
        operateur_paiement: operateurPaiement,
        preuve_paiement_url: preuvePaiementUrl,
        adresse_livraison: adresseLivraison,
        notes,
        ...(ficheClientId ? { fiche_client_id: ficheClientId } : {}),
        // Part déjà réglée avec le solde : le livreur ne doit pas la réclamer (montant_total reste complet).
        ...(soldeUtilise > 0 ? { solde_utilise: Math.round(soldeUtilise) } : {}),
        ...(type === 'livraison' && livraisonDirecte && fraisReels > 0 ? { livraison_directe: true } : {}),
        // null = non concerné ; 0 = rien à remettre au livreur (Zandofood paie la course) ; >0 = à remettre.
        ...(type === 'livraison' && modePaiement === 'mobile_money' && fraisLivraisonAuLivreur !== null && fraisLivraisonAuLivreur >= 0
          ? { frais_livraison_au_livreur: fraisLivraisonAuLivreur }
          : {}),
      })
      .select()
      .single()

    if (orderError) throw orderError

    // 3. Insérer les lignes de commande
    const orderItems = items.map(i => ({
      order_id:      order.id,
      menu_item_id:  i.menu_item_id,
      quantite:      i.quantite,
      prix_unitaire: i.prix_unitaire,
      sous_total:    i.prix_unitaire * i.quantite,
    }))

    const { error: itemsError } = await supabase.from('order_items').insert(orderItems)

    if (itemsError) {
      await supabase.from('orders').delete().eq('id', order.id)
      throw itemsError
    }

    // 4. Décrémenter le stock des articles suivis (best-effort, atomique
    //    côté serveur — ne fait rien pour les articles dont le stock n'est
    //    pas suivi). Un échec isolé ne doit jamais faire échouer la commande.
    //    Promise.resolve(...) car supabase.rpc() renvoie un thenable, pas une
    //    vraie Promise — pas de .catch() natif sans ce wrapper.
    for (const i of items) {
      Promise.resolve(
        supabase.rpc('decrementer_stock', { p_menu_item_id: i.menu_item_id, p_quantite: i.quantite })
      ).catch(() => {})
    }

    // 5. Déduire le solde utilisé du profil client (best-effort)
    if (soldeUtilise > 0) {
      Promise.resolve(
        supabase.rpc('deduire_solde', { p_client_id: clientId, p_montant: soldeUtilise })
      ).catch(() => {})
    }

    // 6. Incrémenter le compteur d'utilisation de la promo (best-effort)
    if (promoSource === 'platform' && promoCode) {
      incrementPlatformPromoUsage(promoCode).catch(() => {})
    } else if (promoId) {
      incrementPromoUsage(promoId, promoNbActuel).catch(() => {})
    }

    return { data: order, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/**
 * Récupère toutes les commandes d'un client (plus récentes en premier)
 * avec le nom du restaurant et les noms des articles commandés.
 * Inclut l'avis existant s'il y en a un (pour afficher le formulaire ou non).
 */
export async function getOrdersByClient(clientId) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        restaurant:restaurants(id, nom, logo_url),
        order_items(
          quantite,
          prix_unitaire,
          sous_total,
          menu_item:menu_items(nom)
        ),
        reviews(id, note, commentaire)
      `)
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return { data: data ?? [], error: null }
  } catch (err) {
    return { data: [], error: err.message }
  }
}

/**
 * Récupère une commande par son UUID avec tous les détails :
 * restaurant, livreur, articles commandés.
 */
export async function getOrderById(id) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        restaurant:restaurants(id, nom, logo_url, adresse, latitude, longitude),
        order_items(
          quantite,
          prix_unitaire,
          sous_total,
          menu_item:menu_items(nom, image_url, temps_preparation)
        )
      `)
      .eq('id', id)
      .single()

    if (error) throw error

    // Récupérer le livreur séparément pour éviter l'ambiguïté de FK
    if (data.livreur_id) {
      const { data: livreur } = await supabase
        .from('profiles')
        .select('nom, telephone')
        .eq('id', data.livreur_id)
        .single()
      data.livreur = livreur ?? null
    }

    // Position en direct du livreur (nullable — tant qu'aucun point GPS n'a été reçu)
    const { data: livraison } = await supabase
      .from('deliveries')
      .select('position_actuelle, statut')
      .eq('order_id', id)
      .maybeSingle()
    data.delivery = livraison ?? null

    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/**
 * Met à jour le statut d'une commande.
 * @param {string} orderId
 * @param {string} statut — valeur de l'enum statut_commande
 * @param {object} champsSupplementaires — champs additionnels à mettre à jour
 *        en même temps (ex : temps_preparation_minutes à l'acceptation)
 */
export async function updateOrderStatus(orderId, statut, champsSupplementaires = {}) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .update({ statut, ...champsSupplementaires })
      .eq('id', orderId)
      .select()
      .single()

    if (error) throw error
    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/**
 * Soumet un avis client pour une commande livrée.
 * La RLS garantit qu'une seule review est possible par commande.
 *
 * @param {{ clientId, restaurantId, orderId, note, commentaire }} params
 */
export async function submitReview({ clientId, restaurantId, orderId, note, commentaire }) {
  try {
    const { data, error } = await supabase
      .from('reviews')
      .insert({ client_id: clientId, restaurant_id: restaurantId, order_id: orderId, note, commentaire })
      .select()
      .single()

    if (error) throw error

    // La note moyenne du restaurant est recalculée côté base par un trigger
    // (recalculer_note_restaurant, SECURITY DEFINER sur la table reviews) —
    // pas ici. Un essai précédent le faisait via un UPDATE direct sur
    // `restaurants` depuis le client, mais aucune policy RLS n'autorise un
    // client à modifier cette table : l'update échouait silencieusement à
    // chaque avis, et la note affichée ne bougeait jamais.

    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}

/**
 * Signale un problème sur une commande livrée (ex : rien reçu, erreur de plat).
 * Ne bloque pas le statut de la commande — sert de couche de confiance
 * a posteriori pour l'équipe support, sans retarder le livreur.
 */
export async function reportOrderIssue(orderId, clientId, motif) {
  try {
    const { data, error } = await supabase
      .from('signalements')
      .insert({ order_id: orderId, client_id: clientId, motif })
      .select()
      .single()

    if (error) throw error
    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message }
  }
}
