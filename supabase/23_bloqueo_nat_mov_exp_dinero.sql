-- =====================================================================
-- Fichero Pokémon RPG · 23: bloqueo de Naturaleza y Movimientos, y Experiencia y Dinero solo del Master
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- Reemplaza proteger_ficha_fijada() (SQL 10). Cambios:
-- 1. Ficha fijada (data.bloq = true): además de lo anterior, la Naturaleza ('nat') y los
--    Movimientos ('moves') tampoco cambian para un jugador.
-- 2. Experiencia ('exp', 'expHist'): solo la cambia el Master, con la ficha fijada o no.
-- 3. Dinero ('dinero'): el jugador solo puede bajarlo (compras en la Tienda), nunca subirlo.
--    Un Master lo ajusta libremente.
-- Exp. Vínculo ('expVinc') no va en el trigger: los objetos (Bayas, Polvos) la cambian al usarlos
-- y el trigger no distingue ese uso de una edición a mano. La app bloquea la edición a mano para jugadores.
-- Nota: como en el SQL 10, el trigger no aplica a los Masters; el bloqueo para Masters
-- (Naturaleza y Movimientos con el candado) es de la app.
-- =====================================================================

create or replace function public.proteger_ficha_fijada() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; na jsonb;
begin
  if public.es_master() then return new; end if;

  -- 2 y 3: Experiencia y Dinero (siempre, con la ficha fijada o no)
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

  -- 1: ficha fijada
  if coalesce((old.data->>'bloq')::boolean, false) then
    foreach k in array array['habilidad','nat','moves','tal','meritos','defectos','rasgoOp'] loop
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
