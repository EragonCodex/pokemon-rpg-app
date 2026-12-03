-- =====================================================================
-- Fichero Pokémon RPG · 19: notas con editores, Bitácora pública y «leído» por cuenta
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- 1. Notas: data.editores (lista de uids) puede leer y editar la nota (texto y contenido), pero
--    no cambiar su visibilidad ni su lista de editores: eso lo hace el autor o un Master.
-- 2. Bitácora: data.vis = 'todos' la ven todos los jugadores de la mesa (Experiencia es pública).
--    'masters' y 'yo' siguen como antes.
-- 3. Lectura: cada jugador guarda sus propias notas leídas (ping) en su fila de lectura; no escribe
--    en la nota ajena.
-- =====================================================================

-- 1. Notas con editores ------------------------------------------------
create or replace function public.es_editor_nota(d jsonb) returns boolean
language sql stable set search_path = public as $$
  select coalesce(d->'editores', '[]'::jsonb) ? (auth.uid()::text);
$$;
grant execute on function public.es_editor_nota(jsonb) to authenticated;

drop policy if exists not_ver on public.notas;
create policy not_ver on public.notas for select to authenticated
  using (owner = auth.uid()
         or coalesce(data->>'vis','priv') = 'pub'
         or (public.es_master() and coalesce(data->>'vis','priv') = 'priv')
         or public.es_editor_nota(data));

drop policy if exists not_editar on public.notas;
create policy not_editar on public.notas for update to authenticated
  using (owner = auth.uid()
         or (public.es_master() and coalesce(data->>'vis','priv') <> 'yo')
         or public.es_editor_nota(data))
  with check (owner = auth.uid() or public.es_master() or public.es_editor_nota(data));

-- Un editor no cambia la visibilidad ni la lista de editores de la nota
create or replace function public.proteger_nota_editor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.es_master() or new.owner = auth.uid() then return new; end if;
  new.data := jsonb_set(jsonb_set(new.data, '{vis}', coalesce(old.data->'vis', '"priv"'::jsonb)),
                        '{editores}', coalesce(old.data->'editores', '[]'::jsonb));
  return new;
end $$;
drop trigger if exists nota_editor on public.notas;
create trigger nota_editor before update on public.notas
  for each row execute function public.proteger_nota_editor();

-- 2. Bitácora pública ---------------------------------------------------
drop policy if exists bit_ver on public.bitacora;
create policy bit_ver on public.bitacora for select to authenticated
  using (coalesce(data->>'vis','masters') = 'todos'
         or (public.es_master() and (coalesce(data->>'vis','masters') <> 'yo' or coalesce(data->>'autor','') in ('', auth.uid()::text))));

-- 3. «Leído» por cuenta -------------------------------------------------
create table if not exists public.lectura (
  id         uuid        not null references auth.users(id) on delete cascade,
  mesa_id    int         not null default 1,
  data       jsonb       not null default '{}'::jsonb,
  actualizado timestamptz not null default now(),
  primary key (id, mesa_id)
);
alter table public.lectura enable row level security;
drop policy if exists lec_ver on public.lectura;
drop policy if exists lec_crear on public.lectura;
drop policy if exists lec_editar on public.lectura;
create policy lec_ver on public.lectura for select to authenticated using (id = auth.uid());
create policy lec_crear on public.lectura for insert to authenticated with check (id = auth.uid());
create policy lec_editar on public.lectura for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.lectura;
exception when duplicate_object then null; end $$;
