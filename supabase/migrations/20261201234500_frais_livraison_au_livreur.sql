-- Commande payée par Mobile Money et livrée par Zando Delivery (décision du porteur du projet,
-- 1er décembre 2026) : le client envoie le prix du repas au restaurant par Mobile Money et remet
-- la course en espèces au livreur Zando. Cette colonne garde la part annoncée au client comme
-- « à remettre au livreur » (FCFA). Vide = rien à remettre au livreur (espèces : le livreur
-- encaisse déjà tout ; anciennes versions de l'app : tout a été envoyé au restaurant).
alter table public.orders add column if not exists frais_livraison_au_livreur integer;
