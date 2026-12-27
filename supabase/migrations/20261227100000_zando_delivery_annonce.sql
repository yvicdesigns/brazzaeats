-- Zando Delivery prévenu dès l'arrivée d'une commande à livrer (décision du 27 décembre 2026).
--
-- Avant : Zando Delivery n'apprenait l'existence d'une commande qu'au moment où elle était
-- « prête » (déclencheur orders_realtime_status, inchangé). Maintenant, la fonction
-- zando-delivery-create est aussi appelée à l'arrivée de la commande, quand elle est acceptée ou
-- mise en préparation, et quand elle est annulée : elle envoie alors à Zando une simple annonce
-- (le quartier seul) ou la retire. La livraison reste créée quand la commande est prête.
-- Déclencheur séparé : rien n'est modifié dans l'existant.

create or replace function public.zando_delivery_annoncer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  service_key text;
begin
  begin
    if new.type = 'livraison'
       and new.statut in ('en_attente', 'acceptée', 'en_préparation', 'annulée')
       and (tg_op = 'INSERT' or old.statut is distinct from new.statut)
       and coalesce(
             (select mode_livraison from public.restaurants where id = new.restaurant_id),
             (select mode_livraison from public.platform_settings where id = 1),
             'independants'
           ) = 'zando_delivery' then
      select decrypted_secret into service_key from vault.decrypted_secrets where name = 'service_role_key';
      perform net.http_post(
        url := 'https://oecjihnwisuieriswcvh.supabase.co/functions/v1/zando-delivery-create',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || service_key),
        body := jsonb_build_object('order_id', new.id)
      );
    end if;
  exception when others then
    raise warning 'zando_delivery_annoncer : %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.zando_delivery_annoncer() from public, anon, authenticated;

drop trigger if exists trg_zando_delivery_annoncer on public.orders;
create trigger trg_zando_delivery_annoncer
  after insert or update of statut on public.orders
  for each row execute function public.zando_delivery_annoncer();
