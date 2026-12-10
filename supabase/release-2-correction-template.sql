-- Plantilla para revisión de correcciones con evidencia, después de migrar y obtener autorización.
-- La entrada está vacía y la transacción siempre se revierte para previsualizar.
BEGIN;
CREATE TEMP TABLE reviewed_candidates (
  station_id uuid PRIMARY KEY,
  decision text NOT NULL CHECK (decision IN ('APROBADO', 'RECHAZADO', 'SUSPENDIDO')),
  evidence text,
  registry_reference text,
  reason text
) ON COMMIT DROP;

-- Cargar aquí los UUID revisados y las referencias documentales reales.
SELECT g.id, g.name, g.status AS actual, c.decision AS propuesto, c.evidence, c.registry_reference, c.reason
FROM reviewed_candidates c JOIN public.gas_stations g ON g.id = c.station_id ORDER BY g.name;

-- Una vez verificada la previsualización, aplicar cada decisión desde el panel SUPER_ADMIN
-- o llamar a manage_release_2_station con una sesión administrativa autorizada.
-- Para duplicados y registros de prueba usar revisión/suspensión. Conservar sus relaciones.
ROLLBACK;
