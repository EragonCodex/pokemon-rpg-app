-- =====================================================================
-- Fichero Pokémon RPG · 28: Pokédex igual que la BBDD (Etapa 11, Rango 7, Tipo Mov 268)
-- © 2026 Gonzalo Toro · Pokémon RPG
-- Reejecutable. No contiene datos de jugadores.
-- =====================================================================
update public.especies set data = jsonb_set(data, '{5}', to_jsonb('Evolucion'::text))
 where id in ('P0042_1','P0057_1','P0082_1','P0112_1','P0117_1','P0206_1','P0217_1','P0221_1','P0233_1','P0399_1','P0884_1');
update public.especies set data = jsonb_set(data, '{6}', to_jsonb('Amateur'::text))
 where id in ('P0106_1','P0107_1','P0221_1','P0290_1','P0291_1');
update public.especies set data = jsonb_set(data, '{6}', to_jsonb('Master'::text))
 where id in ('P0628_1','P0724_1');
update public.especies set data = jsonb_set(data, '{7}', to_jsonb(replace(data->>7, ', ', '; ')))
 where data->>7 like '%, %';
