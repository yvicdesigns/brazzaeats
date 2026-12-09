-- Livraison directe (option payante de Zando Delivery, décision du porteur du projet,
-- 9 décembre 2026) : le client paie un supplément pour que son livreur ne transporte que sa
-- commande. Le supplément est compris dans frais_livraison. Ajout seul, faux par défaut.
alter table public.orders
  add column if not exists livraison_directe boolean not null default false;
