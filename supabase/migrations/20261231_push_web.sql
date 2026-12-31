-- Notifications sur le site (Web Push) : un appareil web s'enregistre avec la plateforme 'web'
-- et son abonnement (JSON) dans la colonne token.
alter table public.push_tokens drop constraint if exists push_tokens_platform_check;
alter table public.push_tokens add constraint push_tokens_platform_check
  check (platform = any (array['ios'::text, 'android'::text, 'web'::text]));
