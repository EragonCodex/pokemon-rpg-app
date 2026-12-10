-- =====================================================================
-- Fichero Pokémon RPG · 20: Experiencia por mesa
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- La tabla de Experiencia (Herramientas › Experiencia) guarda sus valores y sus
-- columnas en una fila por mesa, para que todos los Masters de la mesa la vean igual.
-- Solo la leen y la escriben los Masters de esa mesa (es_master_de); los jugadores
-- no tienen acceso.
-- =====================================================================

create table if not exists public.experiencia (
  mesa_id     int primary key,
  data        jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

alter table public.experiencia enable row level security;

drop policy if exists exp_ver on public.experiencia;
create policy exp_ver on public.experiencia for select to authenticated
  using (public.es_master_de(mesa_id));

drop policy if exists exp_crear on public.experiencia;
create policy exp_crear on public.experiencia for insert to authenticated
  with check (public.es_master_de(mesa_id));

drop policy if exists exp_editar on public.experiencia;
create policy exp_editar on public.experiencia for update to authenticated
  using (public.es_master_de(mesa_id)) with check (public.es_master_de(mesa_id));

grant select, insert, update on public.experiencia to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'experiencia') then
    alter publication supabase_realtime add table public.experiencia;
  end if;
end $$;
