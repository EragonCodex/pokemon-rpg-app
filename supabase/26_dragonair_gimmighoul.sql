-- =====================================================================
-- Fichero Pokémon RPG · 26: Dragonair montable y Gimmighoul Cofre en Amateur
-- © 2026 Gonzalo Toro · Pokémon RPG
-- Igual que la hoja Pokedex de la BBDD. Reejecutable. No contiene datos de jugadores.
-- =====================================================================
update public.especies
   set data = jsonb_set(jsonb_set(data, '{21}', to_jsonb('Agua; Bajo el agua; Aire'::text)),
                        '{22}', to_jsonb('Cesta de carga; Silla marina; Balsa; Silla marina doble'::text))
 where id = 'P0148_1' and data->>1 = 'Dragonair';
update public.especies set data = jsonb_set(data, '{6}', to_jsonb('Amateur'::text))
 where id = 'P0999_1' and data->>1 = 'Gimmighoul';
