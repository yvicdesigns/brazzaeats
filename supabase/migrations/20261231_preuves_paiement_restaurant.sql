-- Le restaurant d'une commande peut ouvrir la preuve de paiement liée
-- (nécessaire pour les liens temporaires quand le dossier sera privé).
create policy "payment-proofs: restaurant de la commande"
on storage.objects for select to authenticated
using (
  bucket_id = 'payment-proofs'
  and exists (
    select 1 from public.orders o
     where o.preuve_paiement_url like '%/payment-proofs/' || storage.objects.name
       and public.owns_restaurant(o.restaurant_id)
  )
);

-- À FAIRE après la sortie des nouvelles versions des stores :
--   update storage.buckets set public = false where id = 'payment-proofs';
