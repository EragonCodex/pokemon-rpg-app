-- 21 · Mochilas: nombres, precios y efectos nuevos de la Tienda (2026-12-22)
-- Aplicar DESPUÉS de publicar la app con los kits de oficio. Se puede repetir: la segunda vez no cambia nada.
-- Guarda la Mochila anterior en respaldo_mochilas (sin políticas: nadie la lee desde la app).
begin;
create table if not exists public.respaldo_mochilas (
  ficha_id text not null, fecha timestamptz not null default now(), mochila jsonb not null, primary key (ficha_id, fecha));
alter table public.respaldo_mochilas enable row level security;
revoke all on public.respaldo_mochilas from anon, authenticated;

-- nombre viejo → lista de ítems nuevos; los repetidos se juntan sumando la cantidad
create function pg_temp.mochila_nueva(m jsonb) returns jsonb language plpgsql as $f$
declare r jsonb := '[]'; i jsonb; n jsonb; e jsonb; pos int; o text; l jsonb; destinos text[]; mapa jsonb := $j${
 "Ración humana (día)": [
  {
   "obj": "Ración de campo (día)",
   "peso": 0.6,
   "precio": 250,
   "efecto": "Comida para 1 día."
  }
 ],
 "Ración humana compacta (día)": [
  {
   "obj": "Ración de campo (día)",
   "peso": 0.6,
   "precio": 250,
   "efecto": "Comida para 1 día."
  }
 ],
 "Ración humana reforzada (día)": [
  {
   "obj": "Ración de esfuerzo (día)",
   "peso": 0.8,
   "precio": 400,
   "efecto": "Comida para 1 día de esfuerzo intenso."
  }
 ],
 "Ración Pokémon común (día)": [
  {
   "obj": "Ración Pokémon de campo (día)",
   "peso": 0.5,
   "precio": 60,
   "efecto": "Comida para 1 día por Pokémon."
  }
 ],
 "Pienso de campo (día)": [
  {
   "obj": "Ración Pokémon de campo (día)",
   "peso": 0.5,
   "precio": 60,
   "efecto": "Comida para 1 día por Pokémon."
  }
 ],
 "Ración Pokémon larga ruta (día)": [
  {
   "obj": "Ración Pokémon de larga ruta (día)",
   "peso": 0.5,
   "precio": 150,
   "efecto": "Comida para 1 día; liviana para viajes largos."
  }
 ],
 "Pienso de larga ruta (día)": [
  {
   "obj": "Ración Pokémon de larga ruta (día)",
   "peso": 0.5,
   "precio": 150,
   "efecto": "Comida para 1 día; liviana para viajes largos."
  }
 ],
 "Pienso premium (día)": [
  {
   "obj": "Ración Pokémon premium (día)",
   "peso": 0.5,
   "precio": 140,
   "efecto": "Comida para 1 día que encanta a los Pokémon."
  }
 ],
 "Pienso grande (día)": [
  {
   "obj": "Ración Pokémon grande (día)",
   "peso": 0.5,
   "precio": 180,
   "efecto": "Comida para 1 día de un Pokémon Grande o mayor."
  }
 ],
 "Pienso de expedición (día)": [
  {
   "obj": "Ración Pokémon de expedición (día)",
   "peso": 0.5,
   "precio": 270,
   "efecto": "Comida para 1 día; +1 a la Energía del Pokémon durante la ruta."
  }
 ],
 "Pienso base": [
  {
   "obj": "Alimento de cría base",
   "peso": 1,
   "precio": 200,
   "efecto": "Material para Crianza. Comida base para las crías."
  }
 ],
 "Kit de costura de campo": [
  {
   "obj": "Set de costura",
   "peso": 0.3,
   "precio": 125,
   "efecto": "+1 en tiradas de Confección. Repara ropa y tiendas en ruta."
  }
 ],
 "Kit de cocina": [
  {
   "obj": "Ollas portátiles",
   "peso": 1.5,
   "precio": 990,
   "efecto": "+1 en tiradas de Cocinero. +2 en tiradas de Supervivencia para cocinar."
  }
 ],
 "Set de ollas": [
  {
   "obj": "Ollas portátiles",
   "peso": 1.5,
   "precio": 990,
   "efecto": "+1 en tiradas de Cocinero. +2 en tiradas de Supervivencia para cocinar."
  }
 ],
 "Olla pequeña": [
  {
   "obj": "Ollas portátiles",
   "peso": 1.5,
   "precio": 990,
   "efecto": "+1 en tiradas de Cocinero. +2 en tiradas de Supervivencia para cocinar."
  }
 ],
 "Olla mediana": [
  {
   "obj": "Ollas portátiles",
   "peso": 1.5,
   "precio": 990,
   "efecto": "+1 en tiradas de Cocinero. +2 en tiradas de Supervivencia para cocinar."
  }
 ],
 "Aceite vegetal 1 L": [
  {
   "obj": "Aceite vegetal",
   "peso": 1,
   "precio": 200,
   "efecto": "Material para Cocina. Permite freír, saltear y unir ingredientes."
  }
 ],
 "Miel 250 g": [
  {
   "obj": "Miel",
   "peso": 0.3,
   "precio": 620,
   "efecto": "Decoración para Cocina de sabor dulce"
  }
 ],
 "Bloc de campo": [
  {
   "obj": "Cuaderno de campo",
   "peso": 0.3,
   "precio": 65,
   "efecto": "Registra rutas y Pokémon vistos."
  }
 ],
 "Cuaderno de notas": [
  {
   "obj": "Cuaderno de campo",
   "peso": 0.3,
   "precio": 65,
   "efecto": "Registra rutas y Pokémon vistos."
  }
 ],
 "Silbato de rescate": [
  {
   "obj": "Silbato de emergencia",
   "peso": 0.3,
   "precio": 70,
   "efecto": "Se oye a 1 km: pide ayuda o llama a los Pokémon."
  }
 ],
 "Filtro de agua": [
  {
   "obj": "Filtro portátil de agua",
   "peso": 0.3,
   "precio": 730,
   "efecto": "Potabiliza agua de río o lago para todo el grupo."
  }
 ],
 "Pastilla purificadora": [
  {
   "obj": "Pastilla potabilizadora"
  }
 ],
 "Botella térmica": [
  {
   "obj": "Termo 1 L",
   "peso": 1.05,
   "precio": 350,
   "efecto": "Mantiene la bebida fría o caliente durante 12 horas."
  }
 ],
 "Sartén básica": [
  {
   "obj": "Sartén ligera",
   "peso": 0.8,
   "precio": 230,
   "efecto": "Utensilio de campamento."
  }
 ],
 "Sartén de viaje": [
  {
   "obj": "Sartén ligera",
   "peso": 0.8,
   "precio": 230,
   "efecto": "Utensilio de campamento."
  }
 ],
 "Cubiertos de campamento": [
  {
   "obj": "Juego de cubiertos",
   "peso": 0.2,
   "precio": 90,
   "efecto": "Cuchara, tenedor y cuchillo."
  }
 ],
 "Mochila escolar": [
  {
   "obj": "Mochila Básica",
   "peso": 0.8,
   "precio": 200,
   "efecto": "Aumenta en 5 kg la carga máxima."
  }
 ],
 "Bolsa impermeable": [
  {
   "obj": "Bolsa estanca (15 l)",
   "peso": 0.3,
   "precio": 240,
   "efecto": "Mantiene secos 15 litros de equipo, incluso bajo el agua."
  }
 ],
 "Sales de cocina de campo": [
  {
   "obj": "Sal 500 g",
   "peso": 0.5,
   "precio": 40,
   "efecto": "Condimento básico: alcanza para un mes de comidas."
  }
 ],
 "Kit de pintor (Starter)": [
  {
   "obj": "Caballete de pintor",
   "peso": 3,
   "precio": 730,
   "efecto": "+1 en tiradas de Pintor."
  },
  {
   "obj": "Lienzo",
   "peso": 0.5,
   "precio": 200,
   "efecto": "Material para Pintura. Superficie sobre la que se pinta."
  },
  {
   "obj": "Aceite de linaza",
   "peso": 0.5,
   "precio": 150,
   "efecto": "Material para Pintura. Aglutina el pigmento y lo hace fluir."
  },
  {
   "obj": "Imprimación de yeso",
   "peso": 1,
   "precio": 150,
   "efecto": "Material para Pintura. Prepara la superficie para que el color agarre."
  },
  {
   "obj": "Ocre",
   "peso": 0.1,
   "precio": 250,
   "efecto": "Decoración para Pintura de color amarillo"
  },
  {
   "obj": "Blanco de cal",
   "peso": 0.1,
   "precio": 250,
   "efecto": "Decoración para Pintura de color blanco"
  }
 ],
 "Lienzo": [
  {
   "obj": "Lienzo",
   "peso": 0.5,
   "precio": 200,
   "efecto": "Material para Pintura. Superficie sobre la que se pinta."
  }
 ],
 "Aceite de linaza": [
  {
   "obj": "Aceite de linaza",
   "peso": 0.5,
   "precio": 150,
   "efecto": "Material para Pintura. Aglutina el pigmento y lo hace fluir."
  }
 ],
 "Imprimación de yeso": [
  {
   "obj": "Imprimación de yeso",
   "peso": 1,
   "precio": 150,
   "efecto": "Material para Pintura. Prepara la superficie para que el color agarre."
  }
 ],
 "Raciones humanas (5 días)": [
  {
   "obj": "Ración de viaje (5 días)",
   "peso": 3,
   "precio": 1200,
   "efecto": "Comida para 5 días."
  }
 ],
 "Ración humana (3 días)": [
  {
   "obj": "Ración de ruta (3 días)",
   "peso": 1.8,
   "precio": 730,
   "efecto": "Comida para 3 días (se guarda como 3 raciones)."
  }
 ]
}$j$;
begin
  select array_agg(distinct y->>'obj') into destinos from jsonb_each(mapa) z, jsonb_array_elements(z.value) y;
  for i in select * from jsonb_array_elements(m) loop
    o := btrim(coalesce(i->>'obj',''));
    l := case when mapa ? o then mapa->o when o = any(destinos) then jsonb_build_array(jsonb_build_object('obj', o)) end;
    if l is null then r := r || jsonb_build_array(i); continue; end if;
    for n in select * from jsonb_array_elements(l) loop
      pos := null;
      e := i || n;
      if jsonb_array_length(l) > 1 then e := e || '{"eq":""}'; end if;
      select k.ord::int - 1 into pos from jsonb_array_elements(r) with ordinality k(x, ord) where btrim(k.x->>'obj') = n->>'obj' limit 1;
      if pos is null then r := r || jsonb_build_array(e);
      else r := jsonb_set(r, array[pos::text], (r->pos) || n || jsonb_build_object('cant',
        coalesce(nullif(r->pos->>'cant','')::numeric,0) + coalesce(nullif(e->>'cant','')::numeric,0))); end if;
    end loop;
  end loop;
  return r;
end $f$;

create temp table cambios on commit drop as
  select id, data as antes, pg_temp.mochila_nueva(data->'mochila') as nueva from public.fichas
  where jsonb_typeof(data->'mochila') = 'array' and exists (select 1 from jsonb_array_elements(data->'mochila') x where btrim(x->>'obj') = any (array['Raciones humanas (5 días)', 'Ración humana (3 días)', 'Ración humana (día)', 'Ración humana compacta (día)', 'Ración humana reforzada (día)', 'Ración Pokémon común (día)', 'Pienso de campo (día)', 'Ración Pokémon larga ruta (día)', 'Pienso de larga ruta (día)', 'Pienso premium (día)', 'Pienso grande (día)', 'Pienso de expedición (día)', 'Pienso base', 'Kit de costura de campo', 'Kit de cocina', 'Set de ollas', 'Olla pequeña', 'Olla mediana', 'Aceite vegetal 1 L', 'Miel 250 g', 'Bloc de campo', 'Cuaderno de notas', 'Silbato de rescate', 'Filtro de agua', 'Pastilla purificadora', 'Botella térmica', 'Sartén básica', 'Sartén de viaje', 'Cubiertos de campamento', 'Mochila escolar', 'Bolsa impermeable', 'Sales de cocina de campo', 'Kit de pintor (Starter)', 'Lienzo', 'Aceite de linaza', 'Imprimación de yeso']));
delete from cambios where nueva = antes->'mochila';
insert into public.respaldo_mochilas (ficha_id, mochila) select id, antes->'mochila' from cambios;
update public.fichas f set data = jsonb_set(f.data, '{mochila}', c.nueva), actualizado = now() from cambios c where c.id = f.id;
do $$ begin
  if exists (select 1 from public.fichas f join cambios c using (id) where f.data - 'mochila' is distinct from c.antes - 'mochila')
  then raise exception 'Cambió algo fuera de la Mochila: se cancela todo'; end if; end $$;
-- Kit Básico y demás kits de Recompensas guardados por los Masters
update public.config c set valor = jsonb_set(c.valor, '{lista}', (select jsonb_agg(case when jsonb_typeof(x.k->'items')='array'
    then jsonb_set(x.k, '{items}', pg_temp.mochila_nueva(x.k->'items')) else x.k end order by x.o)
  from jsonb_array_elements(c.valor->'lista') with ordinality x(k,o)))
  where c.clave like '%kits%' and jsonb_typeof(c.valor->'lista')='array' and jsonb_array_length(c.valor->'lista')>0;
drop function pg_temp.mochila_nueva(jsonb);
commit;
