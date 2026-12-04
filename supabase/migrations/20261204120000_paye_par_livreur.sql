-- Zandofood ne garde pas l'argent des restaurants : le livreur Zando Delivery paie le restaurant
-- en espèces en prenant la commande. Montant annoncé au livreur et au restaurant (0 = rien à payer,
-- vide = commande d'avant ce fonctionnement).
alter table public.orders
  add column if not exists paye_par_livreur integer;
