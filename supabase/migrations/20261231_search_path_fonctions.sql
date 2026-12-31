-- Audit sécurité du 31/12/2026 : chemin de recherche fixé (avertissement Supabase function_search_path_mutable).
alter function public.award_fidelite_points() set search_path = public;
alter function public.fn_set_updated_at() set search_path = public;
alter function public.is_admin() set search_path = public;
alter function public.maj_note_restaurant() set search_path = public;
alter function public.messages_realtime_trigger() set search_path = public;
alter function public.orders_realtime_status_trigger() set search_path = public;
alter function public.owns_restaurant(p_restaurant_id uuid) set search_path = public;
alter function public.slugifier(p_texte text) set search_path = public;
alter function public.update_restaurant_rating() set search_path = public;
alter function public.utiliser_promo(p_code text) set search_path = public;
