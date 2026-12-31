// ── Base de connaissances de l'assistant Zandofood (sans IA) ──────────
// Chaque réponse est vérifiée dans le code de l'app. À tenir à jour.
// Règles : ne jamais parler de commission aux restaurants, ne jamais
// promettre un prix de livraison fixe, ni un tarif après l'offre.
//
// pour   : 'client' | 'restaurant' | 'livreur' | 'tous'
// mots   : mots-clés (sans accents, minuscules) qui déclenchent la réponse
// actions: boutons proposés sous la réponse ({ label, route })

export const CONNAISSANCES = [
  // ── Général ─────────────────────────────────────────
  {
    id: 'cest-quoi', pour: ['tous'], cat: 'Général',
    q: "Zandofood, c'est quoi ?",
    mots: ['zandofood', 'quoi', 'application', 'app', 'service', 'presentation', 'fonctionne', 'comment ca marche'],
    r: "Zandofood relie les restaurants de Brazzaville aux clients. Vous choisissez vos plats, vous payez en espèces ou par Mobile Money, et vous suivez votre commande jusqu'à votre porte.",
  },
  {
    id: 'villes', pour: ['tous'], cat: 'Général',
    q: 'Dans quelles villes ?',
    mots: ['ville', 'villes', 'brazzaville', 'pointe-noire', 'pointe noire', 'disponible ou', 'zone', 'quartier couvert'],
    r: "Brazzaville pour l'instant. D'autres villes viendront, mais aucune date n'est annoncée.",
  },
  {
    id: 'installer', pour: ['tous'], cat: 'Général',
    q: "Comment installer l'application ?",
    mots: ['installer', 'telecharger', 'play store', 'app store', 'iphone', 'android', 'ecran d accueil', 'store'],
    r: "Sur Android et iPhone, cherchez « Zandofood » dans le Play Store ou l'App Store. Vous pouvez aussi ouvrir zandofood.com et l'ajouter à l'écran d'accueil (sur iPhone : bouton Partager, puis « Sur l'écran d'accueil »).",
  },
  {
    id: 'humain', pour: ['tous'], cat: 'Général',
    q: "Parler à quelqu'un de l'équipe",
    mots: ['humain', 'quelqu un', 'equipe', 'support', 'aide', 'contact', 'whatsapp', 'appeler', 'parler', 'reclamation', 'plainte', 'probleme'],
    r: "L'équipe Zandofood répond sur WhatsApp. Appuyez sur le bouton vert ci-dessous, votre message est déjà préparé.",
    support: true,
  },

  // ── Compte et connexion ─────────────────────────────
  {
    id: 'creer-compte', pour: ['client', 'tous'], cat: 'Compte',
    q: 'Comment créer un compte ?',
    mots: ['creer', 'compte', 'inscription', 'inscrire', 's inscrire', 'nouveau compte', 'enregistrer'],
    r: "C'est gratuit. Appuyez sur « Créer un compte », entrez votre nom, votre numéro (9 chiffres, ex : 06 123 45 67) et un mot de passe.",
    actions: [{ label: 'Créer un compte', route: '/register' }],
  },
  {
    id: 'connexion-numero', pour: ['tous'], cat: 'Compte',
    q: 'Quel numéro taper pour me connecter ?',
    mots: ['connecter', 'connexion', 'identifiant', 'incorrect', 'numero', 'login', 'se connecter', '242', '+242', '00242', 'indicatif'],
    r: "Tapez votre numéro à 9 chiffres, sans indicatif : par exemple 06 123 45 67. L'app ajoute +242 toute seule. Si vous tapez +242 ou 00242, ça marche aussi.",
    actions: [{ label: 'Se connecter', route: '/login' }],
  },
  {
    id: 'mot-de-passe', pour: ['tous'], cat: 'Compte',
    q: "J'ai oublié mon mot de passe",
    mots: ['mot de passe', 'oublie', 'password', 'mdp', 'reinitialiser', 'changer mot de passe', 'perdu'],
    r: "Sur l'écran de connexion, appuyez sur « Mot de passe oublié ». Si votre compte a été créé par l'équipe (restaurant ou livreur), écrivez-nous sur WhatsApp : nous le remettons à zéro.",
    actions: [{ label: 'Mot de passe oublié', route: '/mot-de-passe-oublie' }],
    support: true,
  },
  {
    id: 'compte-gratuit', pour: ['client'], cat: 'Compte',
    q: 'Est-ce que le compte est payant ?',
    mots: ['gratuit', 'payant', 'abonnement', 'frais compte'],
    r: 'Non, le compte client est totalement gratuit.',
  },

  // ── Commander ───────────────────────────────────────
  {
    id: 'commander', pour: ['client'], cat: 'Commander',
    q: 'Comment passer une commande ?',
    mots: ['commander', 'passer commande', 'passer', 'acheter', 'manger', 'etapes', 'comment commander'],
    r: "1. Choisissez un restaurant sur l'accueil.\n2. Ajoutez vos plats au panier.\n3. Ouvrez le panier, puis « Commander ».\n4. Choisissez Livraison ou Retrait, votre adresse et le paiement.\n5. Validez : vous suivez ensuite la commande en direct.",
    actions: [{ label: 'Voir les restaurants', route: '/' }, { label: 'Mon panier', route: '/panier' }],
  },
  {
    id: 'minimum', pour: ['client'], cat: 'Commander',
    q: 'Y a-t-il un minimum de commande ?',
    mots: ['minimum', 'montant minimum', 'petite commande'],
    r: "Non, il n'y a pas de minimum imposé.",
  },
  {
    id: 'retrait', pour: ['client'], cat: 'Commander',
    q: 'Je peux récupérer moi-même ?',
    mots: ['retrait', 'recuperer', 'sur place', 'emporter', 'chercher moi meme', 'pas de livraison'],
    r: "Oui. Au moment de commander, choisissez « Retrait sur place ». Pas de frais de livraison : vous passez prendre votre commande quand elle est prête.",
  },
  {
    id: 'adresse', pour: ['client'], cat: 'Commander',
    q: 'Comment donner mon adresse ?',
    mots: ['adresse', 'position', 'gps', 'localisation', 'ou j habite', 'quartier', 'maison'],
    r: "Au moment de commander, ajoutez votre quartier, votre rue et une indication (ex : portail bleu, après la pharmacie). Vous pouvez enregistrer vos adresses dans Profil pour aller plus vite.",
    actions: [{ label: 'Mon profil', route: '/profil' }],
  },
  {
    id: 'restaurant-ferme', pour: ['client'], cat: 'Commander',
    q: 'Le restaurant est fermé ou un plat manque',
    mots: ['ferme', 'fermee', 'indisponible', 'rupture', 'pas disponible', 'plat manque', 'grise'],
    r: "Un restaurant fermé ou en pause ne prend pas de commande pour le moment. Un plat en rupture est masqué par le restaurant. Réessayez plus tard ou choisissez un autre restaurant.",
  },
  {
    id: 'street-food', pour: ['client'], cat: 'Commander',
    q: "C'est quoi Street Food (Malewa) ?",
    mots: ['street food', 'malewa', 'rubrique', 'categorie', 'fast food', 'grillades'],
    r: "Sur l'accueil, les rubriques (Cuisine africaine, Fast Food, Street Food (Malewa), Grillades…) vous aident à trouver un type de cuisine. Touchez une rubrique pour voir les restaurants concernés.",
    actions: [{ label: "Aller à l'accueil", route: '/' }],
  },

  // ── Paiement et livraison ───────────────────────────
  {
    id: 'payer', pour: ['client'], cat: 'Paiement',
    q: 'Comment payer ?',
    mots: ['payer', 'paiement', 'mobile money', 'mtn', 'airtel', 'momo', 'especes', 'cash', 'argent', 'carte'],
    r: "Deux façons :\n• En espèces à la livraison.\n• Par Mobile Money (MTN ou Airtel) au numéro du restaurant affiché, puis vous envoyez la capture du paiement dans l'app.\nLe paiement Mobile Money n'est pas automatique : le restaurant vérifie la preuve.",
  },
  {
    id: 'preuve', pour: ['client'], cat: 'Paiement',
    q: 'Comment envoyer la preuve Mobile Money ?',
    mots: ['preuve', 'capture', 'screenshot', 'recu', 'justificatif', 'photo paiement'],
    r: "Après avoir payé, faites une capture d'écran du message de confirmation, puis ajoutez-la à l'étape paiement de votre commande. Le restaurant la voit tout de suite.",
  },
  {
    id: 'livraison-prix', pour: ['client', 'tous'], cat: 'Paiement',
    q: 'Combien coûte la livraison ?',
    mots: ['livraison', 'prix livraison', 'frais', 'cout', 'combien', 'tarif', 'distance', '1000', 'cher'],
    r: "Le prix dépend de la distance entre le restaurant et votre adresse. Il est calculé par Zando Delivery et affiché avant de valider. Le retrait sur place est gratuit.",
  },
  {
    id: 'livraison-indispo', pour: ['client'], cat: 'Paiement',
    q: 'Le prix de livraison ne s’affiche pas',
    mots: ['calcul', 'indisponible', 'reessayer', 'prix ne s affiche', 'erreur livraison', 'bloque'],
    r: "Vérifiez votre connexion, puis appuyez sur « Réessayer » dans l'encadré rouge. Si ça ne marche toujours pas, choisissez Retrait sur place ou écrivez-nous.",
    support: true,
  },
  {
    id: 'promo', pour: ['client'], cat: 'Paiement',
    q: 'Comment utiliser un code promo ?',
    mots: ['promo', 'code promo', 'reduction', 'remise', 'coupon', 'bon'],
    r: "Entrez le code au moment de commander, dans le champ code promo. La remise s'affiche avant de valider si le code est valable.",
  },
  {
    id: 'fidelite-client', pour: ['client'], cat: 'Paiement',
    q: 'Carte de fidélité',
    mots: ['fidelite', 'points', 'carte fidelite', 'recompense', 'cadeau', 'solde'],
    r: "Certains restaurants offrent une carte de fidélité : après un certain nombre de commandes, vous gagnez une récompense. Vos points et votre solde sont dans Profil.",
    actions: [{ label: 'Mon profil', route: '/profil' }],
  },

  // ── Suivi ───────────────────────────────────────────
  {
    id: 'suivre', pour: ['client'], cat: 'Suivi',
    q: 'Où en est ma commande ?',
    mots: ['suivre', 'suivi', 'ou est', 'est ou', 'toujours pas', 'pas arrive', 'en est', 'statut', 'livreur', 'arrive', 'quand', 'retard', 'attente', 'longtemps'],
    r: "Ouvrez « Mes commandes » puis votre commande : vous voyez chaque étape (acceptée, en préparation, prête, en livraison) et le livreur sur la carte.",
    actions: [{ label: 'Mes commandes', route: '/mes-commandes' }],
  },
  {
    id: 'annuler', pour: ['client'], cat: 'Suivi',
    q: 'Annuler ou modifier ma commande',
    mots: ['annuler', 'annulation', 'modifier commande', 'changer commande', 'erreur commande', 'rembourser', 'remboursement'],
    r: "Contactez vite le restaurant (son numéro est dans le suivi) ou l'équipe sur WhatsApp en donnant le numéro de commande. Si vous avez payé par Mobile Money, l'équipe vous aide pour le remboursement.",
    actions: [{ label: 'Mes commandes', route: '/mes-commandes' }],
    support: true,
  },
  {
    id: 'refusee', pour: ['client'], cat: 'Suivi',
    q: 'Ma commande a été annulée',
    mots: ['annulee', 'refusee', 'refuse', 'rejetee'],
    r: "Le restaurant n'a pas pu la préparer (plat manquant, trop de commandes…). Vous pouvez recommander ailleurs. Si vous aviez payé par Mobile Money, écrivez-nous avec le numéro de commande.",
    support: true,
  },
  {
    id: 'avis-client', pour: ['client'], cat: 'Suivi',
    q: 'Laisser un avis',
    mots: ['avis', 'note', 'noter', 'etoile', 'commentaire'],
    r: "Une fois la commande livrée, ouvrez-la dans « Mes commandes » : vous pouvez noter le restaurant et laisser un commentaire.",
    actions: [{ label: 'Mes commandes', route: '/mes-commandes' }],
  },

  // ── Notifications ───────────────────────────────────
  {
    id: 'notif', pour: ['tous'], cat: 'Notifications',
    q: 'Je ne reçois pas les notifications',
    mots: ['notification', 'notifications', 'alerte', 'son', 'sonnerie', 'pas recu', 'recois pas', 'muet', 'bip'],
    r: "• Dans l'app : acceptez les notifications quand le téléphone le demande (sinon Réglages du téléphone → Zandofood → Notifications).\n• Sur le site : appuyez sur « Activer les notifications » dans la bannière orange.\n• Sur iPhone avec le site : ajoutez d'abord Zandofood à l'écran d'accueil.\nVérifiez aussi que le mode silencieux est coupé et le volume monté.",
  },

  // ── Restaurant : commandes ──────────────────────────
  {
    id: 'r-nouvelle', pour: ['restaurant'], cat: 'Commandes',
    q: 'Une commande arrive, je fais quoi ?',
    mots: ['nouvelle commande', 'commande arrive', 'accepter', 'traiter', 'sonne', 'que faire'],
    r: "1. Ouvrez « Commandes ».\n2. Appuyez sur « Accepter ».\n3. Quand vous commencez à cuisiner : « Commencer ».\n4. Quand c'est prêt : « Marquer prête ». Le livreur Zando Delivery est alors appelé.\nRépondez vite : le client attend.",
    actions: [{ label: 'Mes commandes', route: '/restaurant/commandes' }],
  },
  {
    id: 'r-refuser', pour: ['restaurant'], cat: 'Commandes',
    q: 'Refuser une commande',
    mots: ['refuser', 'refus', 'ne peux pas', 'rupture', 'annuler commande'],
    r: "Dans « Commandes », appuyez sur « Refuser » puis confirmez. Le client est prévenu tout de suite. Pensez ensuite à marquer le plat en rupture dans « Menu ».",
    actions: [{ label: 'Mes commandes', route: '/restaurant/commandes' }],
  },
  {
    id: 'r-relance', pour: ['restaurant'], cat: 'Commandes',
    q: 'Pourquoi je reçois un rappel ?',
    mots: ['rappel', 'relance', '3 minutes', 'sans reponse', 'pas repondu', 'oublie'],
    r: "Si une commande reste « En attente » plus de 3 minutes, Zandofood vous renvoie une alerte et prévient l'équipe, qui peut vous appeler. Acceptez ou refusez la commande pour l'arrêter.",
    actions: [{ label: 'Mes commandes', route: '/restaurant/commandes' }],
  },
  {
    id: 'r-livreur', pour: ['restaurant'], cat: 'Commandes',
    q: 'Qui livre mes commandes ?',
    mots: ['livreur', 'livraison', 'zando delivery', 'coursier', 'moto', 'qui livre'],
    r: "Zando Delivery. Dès que vous appuyez sur « Marquer prête », un livreur est demandé automatiquement. Le client paie la livraison selon la distance.",
  },
  {
    id: 'r-preuve', pour: ['restaurant'], cat: 'Commandes',
    q: 'Vérifier un paiement Mobile Money',
    mots: ['preuve', 'paiement', 'mobile money', 'verifier', 'capture', 'momo', 'paye'],
    r: "Dans la commande, appuyez sur « Voir la preuve en grand ». Comparez avec le message reçu sur votre téléphone (montant et numéro) avant de préparer.",
    actions: [{ label: 'Mes commandes', route: '/restaurant/commandes' }],
  },
  {
    id: 'r-pause', pour: ['restaurant'], cat: 'Commandes',
    q: 'Mettre le restaurant en pause',
    mots: ['pause', 'debordé', 'deborde', 'trop de commandes', 'fermer', 'arreter', 'ouvert', 'ferme'],
    r: "Sur l'Accueil ou dans Commandes, appuyez sur « Pause » et choisissez la durée. La reprise est automatique, ou appuyez sur « Reprendre ». Pour fermer complètement : Réglages → « Restaurant ouvert ».",
    actions: [{ label: 'Tableau de bord', route: '/restaurant/dashboard' }],
  },
  {
    id: 'r-notif', pour: ['restaurant'], cat: 'Commandes',
    q: 'Ne rater aucune commande',
    mots: ['rater', 'manquer', 'notification', 'son', 'alarme', 'tablette', 'veille', 'entendre'],
    r: "• Gardez l'app ouverte sur une tablette ou un téléphone branché.\n• Activez les notifications (bannière orange en haut si ce n'est pas fait).\n• Réglages → Notifications → « Tester les notifications ».\n• Volume au maximum, mode silencieux coupé.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
  },

  // ── Restaurant : menu ───────────────────────────────
  {
    id: 'r-plat', pour: ['restaurant'], cat: 'Menu',
    q: 'Ajouter ou modifier un plat',
    mots: ['ajouter plat', 'plat', 'menu', 'modifier plat', 'prix', 'photo plat', 'nouveau plat', 'changer prix'],
    r: "Ouvrez « Menu ». Créez d'abord une catégorie (ex : Plats, Boissons), puis ajoutez le plat : nom, prix, photo, temps de préparation. Touchez un plat existant pour le modifier.",
    actions: [{ label: 'Mon menu', route: '/restaurant/menu' }],
  },
  {
    id: 'r-variantes', pour: ['restaurant'], cat: 'Menu',
    q: 'Plusieurs tailles ou prix pour un plat',
    mots: ['variante', 'variantes', 'taille', 'petit', 'grand', 'demi', 'entier', 'plusieurs prix', 'option'],
    r: "Dans le plat, utilisez « Variantes » : par exemple Petit / Grand ou Demi / Entier, chacune avec son prix. Le client choisit en commandant.",
    actions: [{ label: 'Mon menu', route: '/restaurant/menu' }],
  },
  {
    id: 'r-rupture', pour: ['restaurant'], cat: 'Menu',
    q: 'Un plat est fini (rupture)',
    mots: ['rupture', 'fini', 'epuise', 'plus de', 'masquer', 'cacher', 'indisponible', 'horaire plat'],
    r: "Dans « Menu », décochez « Disponible à la commande » : le plat est masqué aux clients. Vous pouvez aussi limiter un plat à certains jours ou heures (« Horaires de disponibilité »).",
    actions: [{ label: 'Mon menu', route: '/restaurant/menu' }],
  },
  {
    id: 'r-stock', pour: ['restaurant'], cat: 'Menu',
    q: 'Gérer mon stock',
    mots: ['stock', 'inventaire', 'quantite', 'ingredient', 'recette', 'mouvement'],
    r: "Deux niveaux :\n• Dans un plat, activez « Suivre le stock » et la quantité disponible : le plat se masque tout seul à zéro.\n• La page « Stock » suit vos ingrédients, recettes et inventaires.",
    actions: [{ label: 'Stock', route: '/restaurant/stock' }, { label: 'Menu', route: '/restaurant/menu' }],
  },

  // ── Restaurant : caisse et revenus ──────────────────
  {
    id: 'r-caisse', pour: ['restaurant'], cat: 'Caisse',
    q: 'Utiliser la caisse',
    mots: ['caisse', 'vente', 'ticket', 'encaisser', 'comptoir', 'vendre sur place'],
    r: "Ouvrez « Caisse ». Au premier passage, comptez l'argent du tiroir : c'est le fond de départ. Ensuite touchez les plats pour faire un ticket et encaissez. Vos ventes sur place et Zandofood sont au même endroit.",
    actions: [{ label: 'Caisse', route: '/restaurant/caisse' }],
  },
  {
    id: 'r-fermer-caisse', pour: ['restaurant'], cat: 'Caisse',
    q: 'Fermer la caisse en fin de journée',
    mots: ['fermer la caisse', 'fin de journee', 'cloture', 'cloturer', 'compter', 'ecart'],
    r: "Dans « Caisse », appuyez sur « Fermer la caisse », comptez l'argent du tiroir et validez. Vous voyez le fond de départ, les ventes et l'écart éventuel.",
    actions: [{ label: 'Caisse', route: '/restaurant/caisse' }],
  },
  {
    id: 'r-revenus', pour: ['restaurant'], cat: 'Caisse',
    q: 'Voir mes revenus et ventes',
    mots: ['revenus', 'chiffre', 'ventes', 'argent', 'gagne', 'statistiques', 'historique', 'versement', 'meilleur plat', 'plats vendus'],
    r: "« Revenus » montre votre chiffre par jour, les plats les plus vendus, les heures de pointe et les versements. L'Accueil donne le résumé du jour.",
    actions: [{ label: 'Revenus', route: '/restaurant/historique' }, { label: 'Tableau de bord', route: '/restaurant/dashboard' }],
  },

  // ── Restaurant : clients et marketing ───────────────
  {
    id: 'r-fidelite', pour: ['restaurant'], cat: 'Clients',
    q: 'Créer une carte de fidélité',
    mots: ['fidelite', 'carte', 'fideliser', 'recompense', 'revenir', 'clients fideles'],
    r: "Plus → Clients → « Carte de fidélité » : choisissez le nombre de commandes et la récompense, puis « Activer la carte ». Vos clients voient leur progression.",
    actions: [{ label: 'Clients', route: '/restaurant/clients' }],
  },
  {
    id: 'r-clients', pour: ['restaurant'], cat: 'Clients',
    q: 'Voir mes clients',
    mots: ['clients', 'fiche client', 'contact client', 'anniversaire', 'message client'],
    r: "Plus → Clients : chaque client a sa fiche avec ses commandes, ses plats préférés, des notes et son anniversaire.",
    actions: [{ label: 'Clients', route: '/restaurant/clients' }],
  },
  {
    id: 'r-promo', pour: ['restaurant'], cat: 'Clients',
    q: 'Créer une promotion',
    mots: ['promotion', 'promo', 'code promo', 'reduction', 'remise', 'offre'],
    r: "Plus → Promotions : créez un code (pourcentage ou montant fixe), avec des dates de début et de fin.",
    actions: [{ label: 'Promotions', route: '/restaurant/promos' }],
  },
  {
    id: 'r-qr', pour: ['restaurant'], cat: 'Clients',
    q: 'Mon QR code et mon lien',
    mots: ['qr', 'qr code', 'lien', 'partager', 'affiche', 'facebook', 'whatsapp statut'],
    r: "Réglages → « QR code et partage » : téléchargez le QR code à coller sur vos tables et partagez votre lien sur WhatsApp ou Facebook.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
  },
  {
    id: 'r-avis', pour: ['restaurant'], cat: 'Clients',
    q: 'Voir les avis',
    mots: ['avis', 'note', 'etoiles', 'commentaire', 'reputation'],
    r: "Plus → Avis : vous voyez toutes les notes et commentaires de vos clients.",
    actions: [{ label: 'Avis', route: '/restaurant/avis' }],
  },

  // ── Restaurant : réglages ───────────────────────────
  {
    id: 'r-profil', pour: ['restaurant'], cat: 'Réglages',
    q: 'Photos, logo, horaires',
    mots: ['photo', 'logo', 'horaires', 'heures', 'description', 'video', 'profil', 'nom restaurant', 'adresse restaurant'],
    r: "Réglages : ajoutez le logo, la photo, la vidéo, l'adresse et les horaires d'ouverture. Un beau profil attire plus de clients.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
  },
  {
    id: 'r-gps', pour: ['restaurant'], cat: 'Réglages',
    q: 'Placer mon restaurant sur la carte',
    mots: ['gps', 'position', 'carte', 'localisation', 'map', 'place'],
    r: "Réglages → Position GPS : appuyez sur « Détecter la position du restaurant » en étant dans le restaurant. Le livreur et le prix de livraison en dépendent.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
  },
  {
    id: 'r-momo', pour: ['restaurant'], cat: 'Réglages',
    q: 'Recevoir les paiements Mobile Money',
    mots: ['mobile money', 'numero mtn', 'numero airtel', 'recevoir paiement', 'momo'],
    r: "Réglages → Mobile Money : entrez votre numéro MTN et/ou Airtel. Les clients paient directement sur ce numéro.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
  },
  {
    id: 'r-validation', pour: ['restaurant'], cat: 'Réglages',
    q: '« En attente de validation »',
    mots: ['validation', 'en attente', 'valide', 'visible', 'pas visible', 'clients ne voient pas', 'apparait pas'],
    r: "Votre restaurant devient visible aux clients une fois validé par l'équipe. Complétez d'abord photo, logo, GPS, Mobile Money et horaires, puis écrivez-nous pour la validation.",
    actions: [{ label: 'Réglages', route: '/restaurant/profil' }],
    support: true,
  },
  {
    id: 'r-cout', pour: ['restaurant'], cat: 'Réglages',
    q: 'Combien ça coûte pour un restaurant ?',
    mots: ['cout', 'combien', 'payer', 'prix', 'abonnement', 'tarif', 'gratuit', 'offert', 'contrat'],
    r: "Pour démarrer, Zandofood est offert pendant 6 mois. Ensuite ce sera payant : le tarif vous sera donné par écrit avant la fin. Pour toute question, l'équipe vous répond sur WhatsApp.",
    support: true,
  },

  // ── Rejoindre ───────────────────────────────────────
  {
    id: 'rejoindre-resto', pour: ['tous'], cat: 'Rejoindre',
    q: 'Inscrire mon restaurant',
    mots: ['inscrire restaurant', 'mon restaurant', 'rejoindre', 'partenaire', 'devenir restaurant', 'ajouter mon restaurant', 'vendre'],
    r: "Écrivez à l'équipe sur WhatsApp : nous venons vous voir, créons votre compte et mettons votre menu en ligne avec vous.",
    support: true,
  },
  {
    id: 'rejoindre-livreur', pour: ['tous'], cat: 'Rejoindre',
    q: 'Devenir livreur',
    mots: ['livreur', 'devenir livreur', 'travailler', 'emploi', 'job', 'moto'],
    r: "Écrivez à l'équipe sur WhatsApp. Le compte livreur est créé par l'équipe après un échange.",
    support: true,
  },
]

// Questions proposées en premier selon le rôle
export const SUGGESTIONS = {
  client: ['commander', 'livraison-prix', 'payer', 'suivre', 'annuler', 'notif'],
  restaurant: ['r-nouvelle', 'r-notif', 'r-plat', 'r-caisse', 'r-fidelite', 'r-gps'],
  livreur: ['notif', 'connexion-numero', 'humain'],
}
