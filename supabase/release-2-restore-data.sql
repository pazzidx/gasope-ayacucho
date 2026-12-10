-- Plantilla. Generar con release-2-recovery.py y ejecutar primero en un clon aislado.
-- Requiere el esquema de la aplicación y los usuarios de Auth referenciados.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, extensions, public, pg_temp;

DO $gasope_restore$
DECLARE
  copia jsonb := __RESPALDO_JSON__::jsonb;
  firma text := __RESPALDO_FIRMA__;
  tabla text;
  filas jsonb;
  columnas text;
  diferencias boolean;
  insertadas bigint;
BEGIN
  IF copia ->> 'formato' IS DISTINCT FROM 'gasope-release-2-respaldo-parcial-v1'
    OR copia ->> 'antes_de_r2' IS DISTINCT FROM 'true' OR md5(copia::text) IS DISTINCT FROM firma THEN
    RAISE EXCEPTION 'El respaldo anterior a R2 falta o no coincide con la firma';
  END IF;

  FOREACH tabla IN ARRAY ARRAY['public.profiles','public.gas_stations','public.fuel_prices',
    'public.price_confirmations','public.flash_offers','public.route_ads','public.subscriptions']
  LOOP
    filas := copia -> 'datos' -> tabla;
    IF filas IS NULL OR jsonb_array_length(filas) IS DISTINCT FROM (copia -> 'conteos' ->> tabla)::integer THEN
      RAISE EXCEPTION 'Conteo inválido para %', tabla;
    END IF;
    SELECT string_agg(quote_ident(c ->> 'nombre'), ', ' ORDER BY pos) INTO columnas
    FROM jsonb_array_elements(copia -> 'tablas' -> tabla -> 'columnas') WITH ORDINALITY AS cols(c, pos)
    WHERE c ->> 'generada' = '';
    IF columnas IS NULL THEN RAISE EXCEPTION 'Faltan las columnas de %', tabla; END IF;

    -- Detecta un ID compartido con datos posteriores distintos antes de insertar.
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %1$s t JOIN jsonb_array_elements($1) AS b(f)
       ON t.id = (f ->> ''id'')::uuid WHERE f IS DISTINCT FROM
       (SELECT jsonb_object_agg(k, to_jsonb(t) -> k) FROM jsonb_object_keys(f) AS claves(k)))',
      tabla
    ) INTO diferencias USING filas;
    IF diferencias THEN
      RAISE EXCEPTION '% contiene registros con el mismo ID y datos distintos. Conciliar antes de restaurar', tabla;
    END IF;

    EXECUTE format(
      'INSERT INTO %1$s (%2$s) SELECT %2$s FROM jsonb_populate_recordset(NULL::%1$s, $1)
       ON CONFLICT (id) DO NOTHING', tabla, columnas
    ) USING filas;
    GET DIAGNOSTICS insertadas = ROW_COUNT;
    RAISE NOTICE '%: % registros faltantes recuperados', tabla, insertadas;
  END LOOP;
END
$gasope_restore$;

COMMIT;
