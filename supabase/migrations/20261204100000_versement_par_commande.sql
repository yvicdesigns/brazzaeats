-- Versements aux restaurants : dépôt du soir, commande par commande.
-- Chaque commande livrée est rattachée au versement qui l'a réglée, pour
-- qu'elle ne soit jamais comptée deux fois (ni oubliée si elle est livrée
-- après la génération du jour).
alter table public.orders
  add column if not exists versement_id uuid references public.versements(id) on delete set null;

create index if not exists orders_versement_a_faire_idx
  on public.orders (restaurant_id)
  where versement_id is null and statut = 'livrée';

-- Ce que le restaurant a déjà touché directement (Mobile Money, paiement sur place),
-- pour que le détail du versement s'explique : plats − commission − déjà reçu = à déposer.
alter table public.versements
  add column if not exists deja_recu integer not null default 0;
