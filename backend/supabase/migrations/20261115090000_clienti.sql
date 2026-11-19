-- Clienti iscritti al sito, e catalogo con i funghi "in arrivo".
--
-- 1. Un terzo ruolo, "cliente": chi si iscrive dal sito (#/registrati). Vede solo la sua pagina
--    (i libri di ricette) e nient'altro del piano. Ogni nuovo utente di Auth nasce cliente:
--    admin e sola lettura li crea solo l'admin, e il ruolo lo scrive la funzione admin-users.
-- 2. Tutto quello che prima leggeva "chi è entrato" ora lo legge solo lo staff (admin e sola lettura).
-- 3. Il catalogo pubblico mostra tutte le varietà con public = true. Quelle che non sono
--    nell'elenco delle specie vendibili compaiono come "in arrivo": si può dire che interessano,
--    non si vendono finché l'ASL non conferma.

-- ---------------------------------------------------------------------------------------------
-- 1. Il ruolo cliente
-- ---------------------------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'viewer', 'cliente'));
alter table public.profiles alter column role set default 'cliente';

-- I consensi di chi si iscrive, ognuno con la sua data (come nelle richieste del questionario).
create table public.customers (
  id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- ha letto l'informativa (obbligatorio nel modulo; null solo per chi è stato creato in altro modo)
  privacy_at timestamptz,
  -- vuole ricevere aggiornamenti (facoltativo)
  updates_at timestamptz
);
alter table public.customers enable row level security;
revoke all on public.customers from anon;
revoke insert, update, delete, truncate on public.customers from authenticated;
create policy "l'admin e il cliente stesso" on public.customers for select to authenticated using (public.is_admin() or id = auth.uid());

-- Nuovo utente di Auth -> profilo. Il ruolo admin o viewer arriva solo dai metadati app
-- (che scrive il service role); tutti gli altri sono clienti. I login dello staff hanno un nome
-- utente; i clienti entrano con l'email e ricevono un nome interno.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_staff_login boolean := coalesce(new.email, '') like '%@login.piano-agricolo.app';
  v_role text := case when new.raw_app_meta_data ->> 'role' in ('admin', 'viewer') then new.raw_app_meta_data ->> 'role' else 'cliente' end;
begin
  insert into public.profiles (id, username, full_name, role)
  values (
    new.id,
    case when v_staff_login then lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)))
      else 'c-' || substr(replace(new.id::text, '-', ''), 1, 24) end,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 80),
    v_role
  );
  if not v_staff_login and v_role = 'cliente' then
    insert into public.customers (id, privacy_at, updates_at)
    values (new.id,
      case when (new.raw_user_meta_data -> 'privacy') = 'true'::jsonb then now() end,
      case when (new.raw_user_meta_data -> 'updates') = 'true'::jsonb then now() end);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 2. Il piano lo legge solo lo staff
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['crop_catalog', 'farm_settings', 'plantings', 'farm_tasks', 'expenses'] loop
    execute format('drop policy "chi è entrato legge" on public.%I', t);
    execute format('create policy "lo staff legge" on public.%I for select to authenticated using (public._is_staff())', t);
  end loop;
end $$;

drop policy "everyone signed in reads the rule sections" on public.rules_sections;
drop policy "everyone signed in reads the rules" on public.rules_entries;
drop policy "everyone signed in reads the rules history" on public.rules_log;
create policy "staff reads the rule sections" on public.rules_sections for select to authenticated using (public._is_staff());
create policy "staff reads the rules" on public.rules_entries for select to authenticated using (public._is_staff());
create policy "staff reads the rules history" on public.rules_log for select to authenticated using (public._is_staff());

drop policy "chi è entrato vede le persone" on public.profiles;
create policy "lo staff vede le persone, il cliente solo sé" on public.profiles for select to authenticated using (public._is_staff() or id = auth.uid());

do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;
  execute $p$drop policy if exists "rules files: everyone signed in reads" on storage.objects$p$;
  execute $p$create policy "rules files: staff reads" on storage.objects for select to authenticated using (bucket_id = 'rules-files' and public._is_staff())$p$;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 3. Catalogo: public = "si vede sul sito"; le specie fuori elenco si vedono come "in arrivo"
-- ---------------------------------------------------------------------------------------------
create or replace function public.catalog_public()
returns table (id text, "position" int, data jsonb, list_wholesale numeric, list_retail numeric, list_updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.position,
    jsonb_build_object(
      'commonName', v.data -> 'commonName', 'scientificName', v.data -> 'scientificName', 'otherNames', v.data -> 'otherNames',
      'kitchen', v.data -> 'kitchen', 'photo', v.data -> 'photo', 'legal', v.data -> 'legal',
      'shipDays', v.data -> 'shipDays', 'incubationDays', v.data -> 'incubationDays', 'firstHarvestDays', v.data -> 'firstHarvestDays',
      'nutrition', v.data -> 'nutrition'
    ),
    -- niente prezzo per ciò che non si può ancora vendere
    case when v.data ->> 'legal' = 'ammesso' then v.list_wholesale end,
    case when v.data ->> 'legal' = 'ammesso' then v.list_retail end,
    v.list_updated_at
  from public.varieties v
  where v.public
  order by (v.data ->> 'legal' = 'ammesso') desc, v.position, v.id
$$;

create or replace function public.interest_options()
returns table (id text, "position" int, common_name text, scientific_name text, sellable boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.position, v.data ->> 'commonName', v.data ->> 'scientificName', (v.data ->> 'legal' = 'ammesso')
  from public.varieties v
  where v.public
  order by (v.data ->> 'legal' = 'ammesso') desc, v.position, v.id
$$;

create or replace function public.variety_save(p_id text, p_position int, p_public boolean, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := public.current_admin();
  k text;
begin
  if p_id is null or p_id !~ '^[a-z0-9][a-z0-9-]{0,49}$' then raise exception 'ERR_INVALID: codice non valido: solo lettere minuscole, numeri e trattini'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'ERR_INVALID: dati della varietà non validi'; end if;
  if length(btrim(coalesce(p_data ->> 'commonName', ''))) = 0 then raise exception 'ERR_INVALID: indica il nome comune'; end if;
  if length(btrim(coalesce(p_data ->> 'scientificName', ''))) = 0 then raise exception 'ERR_INVALID: indica il nome scientifico'; end if;
  if coalesce(p_data ->> 'legal', '') not in ('ammesso', 'non_in_elenco') then raise exception 'ERR_INVALID: stato legale non valido'; end if;
  foreach k in array array['shipDays', 'incubationDays', 'firstHarvestDays', 'fruitingDays', 'yieldPct'] loop
    if not public._range_ok(p_data -> k) then raise exception 'ERR_INVALID: intervallo non valido (%)', k; end if;
  end loop;
  if not (public._range_ok(p_data #> '{incubation,t}') and public._range_ok(p_data #> '{incubation,rh}')
      and public._range_ok(p_data #> '{fruiting,t}') and public._range_ok(p_data #> '{fruiting,rh}')
      and public._range_ok(p_data #> '{market,wholesale}') and public._range_ok(p_data #> '{market,retail}')) then
    raise exception 'ERR_INVALID: intervallo non valido (temperature, umidità o prezzi di mercato)';
  end if;
  if jsonb_typeof(p_data -> 'yieldPct') = 'object' and (p_data #>> '{yieldPct,max}')::numeric > 100 then
    raise exception 'ERR_INVALID: la resa non può superare il 100%% del peso della balla';
  end if;
  if jsonb_typeof(p_data -> 'supply') <> 'object' or coalesce(p_data #>> '{supply,mode}', '') not in ('balla', 'ingrosso') then
    raise exception 'ERR_INVALID: dati del fornitore non validi';
  end if;

  insert into public.varieties (id, position, public, data, updated_at, updated_by)
  values (p_id, coalesce(p_position, 0), coalesce(p_public, false), p_data - 'public', now(), me.id)
  on conflict (id) do update set position = excluded.position, public = excluded.public, data = excluded.data,
    updated_at = now(), updated_by = me.id;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 4. I libri di ricette
-- ---------------------------------------------------------------------------------------------
-- Una riga per ricetta. data = {title, intro, minutes, serves, ingredients: [..], steps: [..], tip}.
-- Il libro generale ha una ricetta per fungo (in_general); il libro di un fungo le ha tutte.
-- Nessuno le legge dalla tabella tranne lo staff: i clienti passano da books() e book(), che
-- controllano cosa spetta a ognuno.
create table public.recipes (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  variety_id text not null references public.varieties (id) on delete cascade,
  position int not null check (position > 0),
  tier text not null check (tier in ('rapida', 'media', 'lunga')),
  in_general boolean not null default false,
  data jsonb not null check (
    jsonb_typeof(data) = 'object' and length(btrim(coalesce(data ->> 'title', ''))) > 0
    and jsonb_typeof(data -> 'ingredients') = 'array' and jsonb_typeof(data -> 'steps') = 'array'
    and jsonb_typeof(data -> 'minutes') = 'number' and jsonb_typeof(data -> 'serves') = 'number'),
  unique (variety_id, position)
);
alter table public.recipes enable row level security;
revoke all on public.recipes from anon;
revoke insert, update, delete, truncate on public.recipes from authenticated;
create policy "lo staff legge" on public.recipes for select to authenticated using (public._is_staff());

-- I funghi che chi chiama ha chiesto nel questionario, con la stessa email dell'iscrizione.
create function public._my_varieties() returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct it.variety_id
  from public.interest_items it
  join public.interests i on i.id = it.interest_id
  where it.variety_id is not null
    and lower(i.email) = (select lower(u.email) from auth.users u where u.id = auth.uid())
$$;

-- I libri: quello generale (per ogni iscritto) e uno per ogni fungo che ha ricette.
-- unlocked = lo può scaricare: lo staff tutti, il cliente quelli dei funghi che ha preordinato.
create function public.books()
returns table (id text, common_name text, recipes int, unlocked boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := public.current_profile();
  v_staff boolean := me.role in ('admin', 'viewer');
begin
  return query
    select 'generale'::text, null::text, count(*)::int, true
    from public.recipes r where r.in_general
    having count(*) > 0;
  return query
    select v.id, v.data ->> 'commonName', count(*)::int,
      (v_staff or v.id in (select public._my_varieties()))
    from public.recipes r join public.varieties v on v.id = r.variety_id
    group by v.id, v.position, v.data
    order by v.position, v.id;
end $$;

-- Le ricette di un libro, se spetta a chi chiama.
create function public.book(p_id text)
returns table (id text, variety_id text, common_name text, "position" int, tier text, data jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := public.current_profile();
begin
  if p_id = 'generale' then
    return query
      select r.id, r.variety_id, v.data ->> 'commonName', r.position, r.tier, r.data
      from public.recipes r join public.varieties v on v.id = r.variety_id
      where r.in_general
      order by v.position, v.id, r.position;
    return;
  end if;
  if not exists (select 1 from public.recipes r where r.variety_id = p_id) then
    raise exception 'ERR_NOT_FOUND: questo libro non esiste';
  end if;
  if me.role not in ('admin', 'viewer') and p_id not in (select public._my_varieties()) then
    raise exception 'ERR_FORBIDDEN: questo libro si sblocca preordinando il fungo, con la stessa email con cui ti sei iscritta o iscritto';
  end if;
  return query
    select r.id, r.variety_id, v.data ->> 'commonName', r.position, r.tier, r.data
    from public.recipes r join public.varieties v on v.id = r.variety_id
    where r.variety_id = p_id
    order by r.position;
end $$;

-- admin: chi si è iscritto, con i consensi e quanti libri di un fungo ha sbloccato.
create function public.customers_list()
returns table (id uuid, full_name text, email text, created_at timestamptz, privacy_at timestamptz, updates_at timestamptz, books int)
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := public.current_admin();
begin
  return query
    select p.id, p.full_name, u.email::text, coalesce(c.created_at, p.created_at), c.privacy_at, c.updates_at,
      (select count(distinct it.variety_id)::int
       from public.interest_items it join public.interests i on i.id = it.interest_id
       where it.variety_id is not null and lower(i.email) = lower(u.email)
         and exists (select 1 from public.recipes r where r.variety_id = it.variety_id))
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.customers c on c.id = p.id
    where p.role = 'cliente'
    order by coalesce(c.created_at, p.created_at) desc;
end $$;

-- Il cliente cancella la sua iscrizione e i suoi dati (i preordini li cancella l'admin dalle Richieste).
create function public.account_delete() returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public.current_profile();
begin
  if me.role <> 'cliente' then raise exception 'ERR_FORBIDDEN: i login dello staff li gestisce l''admin'; end if;
  delete from auth.users where id = me.id;
end $$;

-- admin: cancella un cliente iscritto.
create function public.customer_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public.current_admin();
begin
  if not exists (select 1 from public.profiles where id = p_id and role = 'cliente') then
    raise exception 'ERR_NOT_FOUND: questo iscritto non esiste più';
  end if;
  delete from auth.users where id = p_id;
end $$;

-- Quanti si sono iscritti nell'ultima ora: lo usa la funzione signup contro le iscrizioni automatiche.
create function public._recent_signups() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.customers where created_at > now() - interval '1 hour'
$$;

revoke execute on function public._my_varieties() from public, anon, authenticated;
revoke execute on function public._recent_signups() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['books()', 'book(text)', 'customers_list()', 'account_delete()', 'customer_delete(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
