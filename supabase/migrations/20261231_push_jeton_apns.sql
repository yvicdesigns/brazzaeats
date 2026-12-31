-- Jeton d'authentification APNs partagé entre les appels de send-push.
-- Apple refuse (429 TooManyProviderTokenUpdates) un jeton renouvelé plus d'une fois toutes les
-- 20 minutes. Chaque appel de la fonction démarrant à neuf, le jeton doit être gardé ici.
-- Lu et écrit uniquement par send-push avec la clé service_role : aucun accès client.
create table if not exists public.push_jeton_apns (
  id      int primary key default 1 check (id = 1),
  jwt     text not null,
  emis_a  timestamptz not null
);
alter table public.push_jeton_apns enable row level security;
revoke all on public.push_jeton_apns from anon, authenticated;
