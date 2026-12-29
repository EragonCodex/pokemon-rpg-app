-- =====================================================================
-- Fichero Pokémon RPG · 26: Dragonair se puede montar (vuela y bucea) y limpieza
-- © 2026 Gonzalo Toro · Pokémon RPG
-- 1. Terrenos y Monturas de Dragonair (P0148_1), igual que la hoja Pokedex de la BBDD.
-- 2. Borra respaldo_mochilas: copia de las Mochilas anterior a los SQL 21 y 22 (2026-12-22), ya usada.
-- Reejecutable. No contiene datos de jugadores.
-- =====================================================================
update public.especies
   set data = jsonb_set(jsonb_set(data, '{21}', to_jsonb('Agua; Bajo el agua; Aire'::text)),
                        '{22}', to_jsonb('Cesta de carga; Silla marina; Balsa; Silla marina doble'::text))
 where id = 'P0148_1' and (data->>21, data->>22) is distinct from
       ('Agua; Bajo el agua; Aire', 'Cesta de carga; Silla marina; Balsa; Silla marina doble');

drop table if exists public.respaldo_mochilas;
