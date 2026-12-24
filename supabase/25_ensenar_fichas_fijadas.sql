-- =====================================================================
-- Fichero Pokémon RPG · 25: «Enseñar» en fichas fijadas (mismo criterio que el uso de bayas)
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- Reemplaza proteger_ficha_fijada() (SQL 23). Único cambio:
-- 1. Ficha fijada (data.bloq = true): los Movimientos ('moves') ya no los protege el servidor.
--    Igual que el Exp. Vínculo y la bonificación de atributos que cambian las bayas al usarse:
--    los cambios automáticos (Enseñar desde el Estuche MT) se graban, y la app sigue
--    bloqueando la edición a mano de los movimientos de un jugador en una ficha fijada.
-- Lo demás queda igual que en el SQL 23: Experiencia, Dinero, el candado, Habilidad,
-- Naturaleza, Talentos, Méritos, Defectos, Reglas y el Rango de los atributos.
-- =====================================================================

create or replace function public.proteger_ficha_fijada() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; na jsonb;
begin
  if public.es_master() then return new; end if;

  -- Experiencia y Dinero (siempre, con la ficha fijada o no)
  foreach k in array array['exp','expHist'] loop
    if old.data ? k then new.data := jsonb_set(new.data, array[k], old.data->k);
    else new.data := new.data - k; end if;
  end loop;
  if coalesce((new.data->>'dinero')::numeric, 0) > coalesce((old.data->>'dinero')::numeric, 0) then
    new.data := jsonb_set(new.data, '{dinero}', coalesce(old.data->'dinero', '0'::jsonb));
  end if;

  -- el candado solo lo pone o lo quita un Master
  if (new.data->'bloq') is distinct from (old.data->'bloq') then
    new.data := case when old.data ? 'bloq' then jsonb_set(new.data, '{bloq}', old.data->'bloq') else new.data - 'bloq' end;
  end if;

  -- ficha fijada (sin 'moves': lo cambian Enseñar y el Estuche; la app bloquea la edición a mano)
  if coalesce((old.data->>'bloq')::boolean, false) then
    foreach k in array array['habilidad','nat','tal','meritos','defectos','rasgoOp'] loop
      if old.data ? k then new.data := jsonb_set(new.data, array[k], old.data->k);
      else new.data := new.data - k; end if;
    end loop;
    if old.data ? 'attr' then
      na := coalesce(new.data->'attr', '{}'::jsonb);
      foreach k in array array['FUE','VIT','ENE','SAB','DES','CAR'] loop
        if old.data->'attr' ? k then
          na := jsonb_set(na, array[k], coalesce(na->k, '{}'::jsonb) || jsonb_build_object('r', coalesce(old.data->'attr'->k->'r', '""'::jsonb)));
        end if;
      end loop;
      new.data := jsonb_set(new.data, '{attr}', na);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists ficha_fijada on public.fichas;
create trigger ficha_fijada before update on public.fichas
  for each row execute function public.proteger_ficha_fijada();
