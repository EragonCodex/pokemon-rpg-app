-- =====================================================================
-- Fichero Pokémon RPG · 24: nota en Bitácora cuando un objeto cambia Exp. Vínculo
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- Solo los Masters escriben en la Bitácora (bit_crear, SQL 01/10). Esta política deja a un
-- jugador crear UNA clase de entrada: la que deja la app al usar un objeto que cambia
-- Exp. Vínculo. Condiciones: autor = él mismo, clase 'Experiencia', vis 'todos', título
-- «Exp. Vínculo · fecha» y una ficha suya en la misma mesa. No puede editarla ni borrarla.
-- =====================================================================

drop policy if exists bit_crear_vinculo on public.bitacora;
create policy bit_crear_vinculo on public.bitacora for insert to authenticated
  with check (
    data->>'autor' = auth.uid()::text
    and data->>'clase' = 'Experiencia'
    and data->>'vis' = 'todos'
    and data->>'titulo' like 'Exp. Vínculo · %'
    and exists (select 1 from public.fichas f where f.owner = auth.uid() and f.mesa_id = bitacora.mesa_id)
  );
