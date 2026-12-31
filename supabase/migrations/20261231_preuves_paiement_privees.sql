-- Audit sécurité du 31/12/2026 : n'importe qui pouvait LISTER et télécharger toutes les preuves de
-- paiement Mobile Money (noms, numéros, montants). On retire la lecture publique par l'API : seul
-- le client qui l'a envoyée (son dossier) et l'admin peuvent lister. L'affichage existant (lien
-- direct enregistré dans la commande, chemin impossible à deviner) continue de fonctionner.
-- Étape suivante prévue : seau privé + liens signés, avec la prochaine version des apps.
drop policy if exists "payment-proofs: lecture publique" on storage.objects;
drop policy if exists "payment-proofs: lecture propriétaire et admin" on storage.objects;
create policy "payment-proofs: lecture propriétaire et admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
