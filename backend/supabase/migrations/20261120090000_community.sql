-- I clienti iscritti: i loro ordini, e la community (bacheca e foto).
--
-- Chi fa cosa (imposto qui, non solo nell'interfaccia):
--   - i clienti iscritti e l'admin leggono e scrivono nella community: tutti vedono tutto,
--     nessuno deve chiedere l'amicizia a nessuno;
--   - il login in sola lettura dello staff (socio, CAA, consulente) non ne fa parte;
--   - chi non è iscritto non vede niente: né i post, né le foto;
--   - un post va online subito. Chiunque può segnalarlo; l'admin lo nasconde o lo cancella.
--     Chi l'ha scritto lo può sempre cancellare;
--   - accanto a ogni post si vede solo il nome e l'iniziale del cognome: mai email o telefono.
-- Le tabelle si leggono e si scrivono solo con le funzioni qui sotto.

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  author uuid not null references public.profiles (id) on delete cascade,
  -- bacheca = una discussione con titolo; foto = una foto con una didascalia
  kind text not null check (kind in ('bacheca', 'foto')),
  topic text check (topic in ('ricette', 'coltivazione', 'domande', 'chiacchiere')),
  tag text check (tag in ('acquisto', 'ricetta', 'progressi')),
  title text check (title is null or length(btrim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 4000),
  -- percorso nel bucket "community": <id di chi scrive>/<uuid>.<estensione>
  photo text check (photo is null or photo ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  variety_id text references public.varieties (id) on delete set null,
  hidden boolean not null default false,
  check (
    (kind = 'bacheca' and title is not null and topic is not null and tag is null and length(btrim(body)) > 0)
    or (kind = 'foto' and photo is not null and tag is not null and title is null and topic is null)
  )
);
create index community_posts_feed_idx on public.community_posts (kind, created_at desc);
create index community_posts_author_idx on public.community_posts (author, created_at desc);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  author uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  hidden boolean not null default false
);
create index community_comments_post_idx on public.community_comments (post_id, created_at);

create table public.community_likes (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  post_id uuid references public.community_posts (id) on delete cascade,
  comment_id uuid references public.community_comments (id) on delete cascade,
  reporter uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (length(btrim(reason)) between 1 and 500),
  closed_at timestamptz,
  check ((post_id is null) <> (comment_id is null))
);
create unique index community_reports_once_idx on public.community_reports (reporter, coalesce(post_id, comment_id)) where closed_at is null;

do $$
declare t text;
begin
  foreach t in array array['community_posts', 'community_comments', 'community_likes', 'community_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Chi fa parte della community: i clienti iscritti e l'admin. Restituisce il suo profilo.
create function public._community_me() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := public.current_profile();
begin
  if me.role not in ('cliente', 'admin') then
    raise exception 'ERR_FORBIDDEN: la community è per chi si è iscritto al sito';
  end if;
  return me;
end $$;

create function public._community_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role in ('cliente', 'admin'))
$$;

-- Il nome che si vede: nome e iniziale del cognome ("Maria R."). L'admin si vede come coltivatrice.
create function public._community_name(p public.profiles) returns text
language sql immutable set search_path = '' as $$
  select case
    when p.role = 'admin' then split_part(btrim(p.full_name), ' ', 1)
    when position(' ' in btrim(p.full_name)) = 0 then btrim(p.full_name)
    else split_part(btrim(p.full_name), ' ', 1) || ' ' || upper(left(regexp_replace(btrim(p.full_name), '^.*\s', ''), 1)) || '.'
  end
$$;

-- I post: della bacheca o delle foto, i più recenti per primi, a pagine (p_before = data dell'ultimo visto).
-- Con p_id, solo quel post. I post nascosti li vedono solo l'admin e chi li ha scritti.
create function public.community_posts(p_kind text default null, p_id uuid default null, p_before timestamptz default null, p_limit int default 20)
returns table (
  id uuid, created_at timestamptz, author_name text, author_staff boolean, mine boolean,
  kind text, topic text, tag text, title text, body text, photo text, variety_id text, variety_name text,
  likes int, liked boolean, comments int, hidden boolean, last_activity timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := public._community_me();
  v_admin boolean := me.role = 'admin';
begin
  return query
    select c.id, c.created_at, public._community_name(a), a.role = 'admin', c.author = me.id,
      c.kind, c.topic, c.tag, c.title, c.body, c.photo, c.variety_id, v.data ->> 'commonName',
      (select count(*)::int from public.community_likes l where l.post_id = c.id),
      exists (select 1 from public.community_likes l where l.post_id = c.id and l.user_id = me.id),
      (select count(*)::int from public.community_comments k where k.post_id = c.id and (not k.hidden or v_admin or k.author = me.id)),
      c.hidden,
      greatest(c.created_at, (select max(k.created_at) from public.community_comments k where k.post_id = c.id and not k.hidden))
    from public.community_posts c
    join public.profiles a on a.id = c.author
    left join public.varieties v on v.id = c.variety_id
    where (p_id is null or c.id = p_id)
      and (p_kind is null or c.kind = p_kind)
      and (p_before is null or c.created_at < p_before)
      and (not c.hidden or v_admin or c.author = me.id)
    order by c.created_at desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $$;

-- I commenti (o le risposte, nella bacheca) di un post, dal più vecchio.
create function public.community_comments(p_post uuid)
returns table (id uuid, created_at timestamptz, author_name text, author_staff boolean, mine boolean, body text, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := public._community_me();
  v_admin boolean := me.role = 'admin';
begin
  if not exists (select 1 from public.community_posts c where c.id = p_post and (not c.hidden or v_admin or c.author = me.id)) then
    raise exception 'ERR_NOT_FOUND: questo post non c''è più';
  end if;
  return query
    select k.id, k.created_at, public._community_name(a), a.role = 'admin', k.author = me.id, k.body, k.hidden
    from public.community_comments k join public.profiles a on a.id = k.author
    where k.post_id = p_post and (not k.hidden or v_admin or k.author = me.id)
    order by k.created_at, k.id;
end $$;

-- Pubblica un post. p è un oggetto:
--   bacheca: {kind: "bacheca", topic, title, body, variety?}
--   foto:    {kind: "foto", tag, photo: "<percorso già caricato>", body?, variety?}
-- La foto deve stare nella cartella di chi pubblica. Al massimo 20 post al giorno a testa.
create function public.community_publish(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := public._community_me();
  v_kind text := p ->> 'kind';
  v_photo text := nullif(btrim(coalesce(p ->> 'photo', '')), '');
  v_variety text := nullif(btrim(coalesce(p ->> 'variety', '')), '');
  v_id uuid;
begin
  if (select count(*) from public.community_posts c where c.author = me.id and c.created_at > now() - interval '1 day') >= 20 then
    raise exception 'ERR_INVALID: hai già pubblicato 20 post oggi, riprova domani';
  end if;
  if v_kind not in ('bacheca', 'foto') then raise exception 'ERR_INVALID: tipo di post sconosciuto'; end if;
  if v_photo is not null and split_part(v_photo, '/', 1) <> me.id::text then
    raise exception 'ERR_FORBIDDEN: questa foto non è tua';
  end if;
  if v_kind = 'foto' and v_photo is null then raise exception 'ERR_INVALID: manca la foto'; end if;
  if v_kind = 'bacheca' and length(btrim(coalesce(p ->> 'title', ''))) = 0 then raise exception 'ERR_INVALID: manca il titolo'; end if;
  if v_kind = 'bacheca' and length(btrim(coalesce(p ->> 'body', ''))) = 0 then raise exception 'ERR_INVALID: scrivi qualcosa nel messaggio'; end if;
  if v_variety is not null and not exists (select 1 from public.varieties v where v.id = v_variety and v.public) then v_variety := null; end if;
  insert into public.community_posts (author, kind, topic, tag, title, body, photo, variety_id)
  values (
    me.id, v_kind,
    case when v_kind = 'bacheca' then p ->> 'topic' end,
    case when v_kind = 'foto' then p ->> 'tag' end,
    case when v_kind = 'bacheca' then btrim(p ->> 'title') end,
    btrim(coalesce(p ->> 'body', '')),
    case when v_kind = 'foto' then v_photo end,
    v_variety
  ) returning id into v_id;
  return v_id;
exception when check_violation then
  raise exception 'ERR_INVALID: controlla i campi del post (titolo fino a 120 caratteri, testo fino a 4000)';
end $$;

create function public.community_comment(p_post uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := public._community_me();
  v_id uuid;
begin
  if not exists (select 1 from public.community_posts c where c.id = p_post and (not c.hidden or c.author = me.id or me.role = 'admin')) then
    raise exception 'ERR_NOT_FOUND: questo post non c''è più';
  end if;
  if (select count(*) from public.community_comments k where k.author = me.id and k.created_at > now() - interval '1 day') >= 100 then
    raise exception 'ERR_INVALID: hai già scritto 100 commenti oggi, riprova domani';
  end if;
  if length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then
    raise exception 'ERR_INVALID: il commento va da 1 a 2000 caratteri';
  end if;
  insert into public.community_comments (post_id, author, body) values (p_post, me.id, btrim(p_body)) returning id into v_id;
  return v_id;
end $$;

-- Mi piace / non mi piace più.
create function public.community_like(p_post uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public._community_me();
begin
  if not exists (select 1 from public.community_posts c where c.id = p_post and not c.hidden) then
    raise exception 'ERR_NOT_FOUND: questo post non c''è più';
  end if;
  if p_on then
    insert into public.community_likes (post_id, user_id) values (p_post, me.id) on conflict do nothing;
  else
    delete from public.community_likes where post_id = p_post and user_id = me.id;
  end if;
end $$;

-- Cancella un post o un commento: chi l'ha scritto, o l'admin.
-- Restituisce il percorso della foto da togliere dallo storage (null se non c'era).
create function public.community_remove(p_post uuid default null, p_comment uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := public._community_me();
  v_photo text;
begin
  if (p_post is null) = (p_comment is null) then raise exception 'ERR_INVALID: indica un post o un commento'; end if;
  if p_post is not null then
    delete from public.community_posts c where c.id = p_post and (c.author = me.id or me.role = 'admin') returning c.photo into v_photo;
  else
    delete from public.community_comments k where k.id = p_comment and (k.author = me.id or me.role = 'admin');
  end if;
  if not found then raise exception 'ERR_FORBIDDEN: puoi cancellare solo quello che hai scritto tu'; end if;
  return v_photo;
end $$;

-- admin: nasconde o rimostra un post o un commento. Nascondere chiude le sue segnalazioni.
create function public.community_hide(p_post uuid, p_comment uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public.current_admin();
begin
  if (p_post is null) = (p_comment is null) then raise exception 'ERR_INVALID: indica un post o un commento'; end if;
  if p_post is not null then
    update public.community_posts set hidden = p_hidden where id = p_post;
  else
    update public.community_comments set hidden = p_hidden where id = p_comment;
  end if;
  if not found then raise exception 'ERR_NOT_FOUND: non c''è più'; end if;
  if p_hidden then
    update public.community_reports set closed_at = now()
    where closed_at is null and (post_id = p_post or comment_id = p_comment);
  end if;
end $$;

-- Segnala un post o un commento all'admin.
create function public.community_report(p_post uuid, p_comment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public._community_me();
begin
  if (p_post is null) = (p_comment is null) then raise exception 'ERR_INVALID: indica un post o un commento'; end if;
  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'ERR_INVALID: scrivi in poche parole cosa non va (fino a 500 caratteri)';
  end if;
  if p_post is not null and not exists (select 1 from public.community_posts where id = p_post)
     or p_comment is not null and not exists (select 1 from public.community_comments where id = p_comment) then
    raise exception 'ERR_NOT_FOUND: non c''è più';
  end if;
  insert into public.community_reports (post_id, comment_id, reporter, reason)
  values (p_post, p_comment, me.id, btrim(p_reason))
  on conflict do nothing;
end $$;

-- admin: le segnalazioni aperte, con il testo segnalato.
create function public.community_reports_open()
returns table (id uuid, created_at timestamptz, reason text, reporter_name text, post_id uuid, comment_id uuid, kind text, excerpt text, author_name text, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := public.current_admin();
begin
  return query
    select r.id, r.created_at, r.reason, public._community_name(rp),
      coalesce(r.post_id, k.post_id), r.comment_id,
      case when r.comment_id is null then c.kind else 'commento' end,
      left(coalesce(k.body, coalesce(c.title || ' — ', '') || c.body), 280),
      public._community_name(a),
      coalesce(k.hidden, c.hidden)
    from public.community_reports r
    join public.profiles rp on rp.id = r.reporter
    left join public.community_comments k on k.id = r.comment_id
    left join public.community_posts c on c.id = coalesce(r.post_id, k.post_id)
    join public.profiles a on a.id = coalesce(k.author, c.author)
    where r.closed_at is null
    order by r.created_at;
end $$;

-- admin: chiude una segnalazione senza nascondere niente.
create function public.community_report_close(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public.current_admin();
begin
  update public.community_reports set closed_at = now() where id = p_id and closed_at is null;
  if not found then raise exception 'ERR_NOT_FOUND: segnalazione già chiusa'; end if;
end $$;

-- I miei ordini: i preordini fatti dal questionario con la stessa email dell'iscrizione.
create function public.my_orders()
returns table (id uuid, created_at timestamptz, kind text, frequency text, status text, note text, items jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := public.current_profile();
begin
  return query
    select i.id, i.created_at, i.kind, i.frequency, i.status, i.note,
      coalesce((select jsonb_agg(jsonb_build_object('variety', it.variety_id, 'label', it.label, 'kg', it.kg) order by it.position)
                from public.interest_items it where it.interest_id = i.id), '[]'::jsonb)
    from public.interests i
    where lower(i.email) = (select lower(u.email) from auth.users u where u.id = me.id)
    order by i.created_at desc;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public._community_me()', 'public._community_member()', 'public._community_name(public.profiles)',
    'public.community_posts(text, uuid, timestamptz, int)', 'public.community_comments(uuid)',
    'public.community_publish(jsonb)', 'public.community_comment(uuid, text)', 'public.community_like(uuid, boolean)',
    'public.community_remove(uuid, uuid)', 'public.community_hide(uuid, uuid, boolean)',
    'public.community_report(uuid, uuid, text)', 'public.community_reports_open()', 'public.community_report_close(uuid)',
    'public.my_orders()'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Le foto: bucket privato. Le vede solo chi fa parte della community; ognuno carica solo
-- nella sua cartella (<id>/...), al massimo 5 MB, solo JPEG, PNG o WebP. Cancella le sue; l'admin tutte.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('community', 'community', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;
  execute $p$create policy "community: i membri vedono" on storage.objects for select to authenticated using (bucket_id = 'community' and public._community_member())$p$;
  execute $p$create policy "community: ognuno carica nella sua cartella" on storage.objects for insert to authenticated with check (bucket_id = 'community' and public._community_member() and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute $p$create policy "community: ognuno cancella le sue, l'admin tutte" on storage.objects for delete to authenticated using (bucket_id = 'community' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()))$p$;
end $$;
