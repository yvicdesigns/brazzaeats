-- Code de collecte à 4 chiffres émis par Zando Delivery pour chaque livraison : le livreur doit
-- le saisir pour prendre le colis en charge, c'est donc le restaurant qui le lui donne au
-- comptoir. Écrit par la fonction zando-delivery-create, affiché sur la commande du restaurant.
alter table public.orders add column if not exists zando_delivery_code_collecte text;
