-- Part de la commande payée avec le solde Zandofood du client (FCFA). Elle n'était écrite nulle
-- part : orders.montant_total garde la valeur complète de la commande, si bien qu'un client payant
-- en espèces se voyait réclamer aussi la part déjà réglée avec son solde. Ce que le client doit
-- encore = montant_total - solde_utilise.
alter table public.orders add column if not exists solde_utilise integer not null default 0;
