-- =====================================================================
-- Fichero Pokémon RPG · 29: la Experiencia ganada histórica solo la corrige el dueño
-- © 2026 Gonzalo Toro · Pokémon RPG
--
-- Reemplaza proteger_ficha_fijada() (SQL 25). Único cambio:
-- 1. Experiencia ganada histórica ('expHist'): el dueño (masters.mesa_id = 0) la cambia libremente.
--    Los demás Masters solo pueden subirla, porque «Aplicar» en la tabla de Experiencia la suma
--    desde su sesión; si un guardado suyo la baja o la quita, se conserva el valor anterior.
--    El casillero para editarla a mano solo aparece en la app del dueño.
-- Lo demás queda igual que en el SQL 25.
-- =====================================================================

create or replace function public.proteger_ficha_fijada() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; na jsonb;
begin
  if public.es_dueno() then return new; end if;
  if public.es_master() then
    -- Los demás Masters la suben con «Aplicar» (tabla de Experiencia), pero nunca la bajan ni la borran
    if coalesce((new.data->>'expHist')::numeric, 0) < coalesce((old.data->>'expHist')::numeric, 0) then
      new.data := jsonb_set(new.data, '{expHist}', old.data->'expHist');
    end if;
    return new;
  end if;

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
