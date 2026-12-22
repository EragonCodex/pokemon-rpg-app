-- 22 · Golosinas de entrenamiento → Bayas de Entrenamiento (2026-12-22)
-- Aplicar DESPUÉS de publicar la app con las 69 Bayas. Se puede repetir: la segunda vez no cambia nada.
-- Cada Golosina pasa a ser 1 Baya, repartidas entre los cinco sabores; las Bayas que ya tenían quedan con su precio y efecto nuevos.
-- «Golosinas de entrenamiento (10)» se cuenta por unidades (así la usó la única ficha que la tiene). Respaldo en respaldo_mochilas (SQL 21).
begin;
create function pg_temp.con_bayas(m jsonb, kit boolean) returns jsonb language plpgsql as $f$
declare r jsonb := '[]'; i jsonb; o text; n int; q int; s int := 0; pos int; x jsonb;
  cinco jsonb := $j$[{"obj": "Baya Frambu", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Picante es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Picante. Cultivo: 3d4 por semana, 4 semanas."}, {"obj": "Baya Monli", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Ácido es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Ácido. Cultivo: 3d4 por semana, 4 semanas."}, {"obj": "Baya Rautan", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Amargo es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Amargo. Cultivo: 3d4 por semana, 4 semanas."}, {"obj": "Baya Aostan", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Dulce es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Dulce. Cultivo: 3d4 por semana, 4 semanas."}, {"obj": "Baya Mais", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Salado es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Salado. Cultivo: 3d4 por semana, 4 semanas."}]$j$;
  ref jsonb := $j${"Baya Aranja": {"obj": "Baya Aranja", "peso": 0.05, "precio": 100, "efecto": "Recupera 10 PS. Equipada: se activa sola en Vida Baja (menos de 50 % de PS) y se consume. Sabor Ácido. Cultivo: 3d4 por semana, 4 semanas."}, "Baya Pabaya": {"obj": "Baya Pabaya", "peso": 0.05, "precio": 1000, "efecto": "Recupera 1/3 de sus PS máximos, o 1/2 si Ácido es su sabor favorito (solo Pokémon). Equipada: se activa sola en Vida Baja (menos de 50 % de PS) y se consume. Sabor Ácido. Cultivo: 1d6 por semana, 3 semanas."}, "Baya Ziuela": {"obj": "Baya Ziuela", "peso": 0.05, "precio": 4000, "efecto": "Cura todos los estados alterados, físico y mental, y da inmunidad a estados durante 2 rondas. Si está equipada, se activa sola y se consume, sin gastar Acción. Todos los sabores. Cultivo: 1d2 por semana, 2 semanas."}, "Baya Frambu": {"obj": "Baya Frambu", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Picante es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Picante. Cultivo: 3d4 por semana, 4 semanas."}, "Baya Monli": {"obj": "Baya Monli", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Ácido es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Ácido. Cultivo: 3d4 por semana, 4 semanas."}, "Baya Rautan": {"obj": "Baya Rautan", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Amargo es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Amargo. Cultivo: 3d4 por semana, 4 semanas."}, "Baya Aostan": {"obj": "Baya Aostan", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Dulce es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Dulce. Cultivo: 3d4 por semana, 4 semanas."}, "Baya Mais": {"obj": "Baya Mais", "peso": 0.05, "precio": 100, "efecto": "+1 a la próxima tirada de entrenamiento, o +3 si Salado es su sabor favorito (solo Pokémon). Una Baya de Entrenamiento por intento. Sabor Salado. Cultivo: 3d4 por semana, 4 semanas."}}$j$;
begin
  for i in select * from jsonb_array_elements(m) loop
    o := btrim(coalesce(i->>'obj',''));
    if o in ('Golosina entrenamiento (unidad)','Golosinas de entrenamiento (10)') then s := s + greatest(0, coalesce(nullif(i->>'cant','')::numeric,0))::int; continue; end if;
    if ref ? o then i := i || (ref->o); end if;
    r := r || jsonb_build_array(i);
  end loop;
  if s = 0 then return r; end if;
  if kit then s := 5; end if;
  for n in 0..4 loop
    q := s / 5 + case when n < s % 5 then 1 else 0 end; if q = 0 then continue; end if;
    x := cinco->n; pos := null;
    select k.ord::int - 1 into pos from jsonb_array_elements(r) with ordinality k(y, ord) where btrim(k.y->>'obj') = x->>'obj' limit 1;
    if pos is null then r := r || jsonb_build_array(x || jsonb_build_object('cant', q) || case when kit then '{}'::jsonb else '{"eq":""}'::jsonb end);
    else r := jsonb_set(r, array[pos::text,'cant'], to_jsonb(coalesce(nullif(r->pos->>'cant','')::numeric,0) + q)); end if;
  end loop;
  return r;
end $f$;
create temp table cambios on commit drop as
  select id, data as antes, pg_temp.con_bayas(data->'mochila', false) as nueva from public.fichas where jsonb_typeof(data->'mochila') = 'array' and jsonb_array_length(data->'mochila') > 0;
delete from cambios where nueva = antes->'mochila';
insert into public.respaldo_mochilas (ficha_id, mochila) select id, antes->'mochila' from cambios;
insert into public.respaldo_mochilas (ficha_id, mochila) select 'config:'||clave, valor from public.config where clave = 'kits' and valor::text like '%Golosina%';
update public.fichas f set data = jsonb_set(f.data, '{mochila}', c.nueva), actualizado = now() from cambios c where c.id = f.id;
do $$ begin
  if (select count(*) from cambios) > 12 then raise exception 'Más fichas de las esperadas: se cancela todo'; end if;
  if exists (select 1 from public.fichas f join cambios c using (id) where f.data - 'mochila' is distinct from c.antes - 'mochila') then raise exception 'Cambió algo fuera de la Mochila: se cancela todo'; end if;
end $$;
update public.config c set valor = jsonb_set(c.valor, '{lista}', (select jsonb_agg(case when jsonb_typeof(x.k->'items')='array' then jsonb_set(x.k, '{items}', pg_temp.con_bayas(x.k->'items', true)) else x.k end order by x.o)
  from jsonb_array_elements(c.valor->'lista') with ordinality x(k,o))) where c.clave = 'kits' and c.valor::text like '%Golosina%';
drop function pg_temp.con_bayas(jsonb, boolean);
commit;
