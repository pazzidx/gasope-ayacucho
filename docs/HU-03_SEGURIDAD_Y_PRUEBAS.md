# HU-03 (`GAS-11`) — Seguridad RLS, Coordinación `HU-12` y Guía de Pruebas

Este documento complementa la implementación de **HU-03 (`GAS-11`): Planes de suscripción** sin modificar `supabase/schema.sql` ni alterar datos compartidos.

---

## 1. Ejecución de pruebas unitarias

Las pruebas unitarias viven en [`tests/subscriptions.test.mjs`](../tests/subscriptions.test.mjs) y utilizan `node:test` + `node:assert/strict` (sin dependencias adicionales).

```bash
node --test tests/subscriptions.test.mjs
```

Cobertura incluida:
- Catálogo centralizado de planes y precios MVP provisionales (`GRATUITO` `S/ 0.00`, `BASICO` `S/ 10.00`, `PRO` `S/ 21.00`, `CORPORATIVO` `S/ 39.00`).
- Formato monetario `S/ XX.XX` y estados iniciales (`ACTIVA` solo para `GRATUITO`; `PENDIENTE` para planes pagados).
- Regla de vigencia: `ends_at = null` al crear la solicitud en `HU-03`, y cálculo de **1 mes calendario exacto** al aprobar (`calculateApprovedSubscriptionPeriod`, incluyendo fin de mes en años bisiestos y no bisiestos).
- Validación `zod` de entradas válidas e inválidas (`plan`, `stationId`).
- Prevención de duplicados, bloqueo de `stationId` para `CONDUCTOR` y bloqueo de múltiples solicitudes `PENDIENTE` en el mismo alcance.

---

## 2. Coordinación de vigencia definitiva con `HU-12` (`GAS-21`)

Para que el usuario no pierda días mientras su solicitud espera revisión:
1. **En `HU-03` (al solicitar un plan pagado)**: se registra con `status = 'PENDIENTE'`, `starts_at = NOW()` (fecha de solicitud) y `ends_at = NULL`.
2. **En `HU-12` (al aprobar por `SUPER_ADMIN`)**: al cambiar `status` de `'PENDIENTE'` a `'ACTIVA'`, el panel de `SUPER_ADMIN` debe fijar:
   - `starts_at = NOW()` (fecha efectiva de aprobación)
   - `ends_at = addExactCalendarMonths(approvedAt, 1)` usando `calculateApprovedSubscriptionPeriod(plan, approvedAt)` exportada en [`src/lib/subscriptions/plans.ts`](../src/lib/subscriptions/plans.ts).

---

## 3. Propuesta SQL de endurecimiento RLS (para coordinar con el equipo)

### Vulnerabilidad detectada en `supabase/schema.sql`
En el esquema actual, la política `subscriptions_insert_own_or_admin` permite insertar cualquier fila donde `user_id = auth.uid()`. Si un usuario autenticado consume directamente la API REST de Supabase con su JWT y la `anon key` (saltándose la Server Action de Next.js), podría:
1. Insertar un plan pagado (`BASICO`, `PRO`, `CORPORATIVO`) con `status = 'ACTIVA'`.
2. Manipular `price_pen` (por ejemplo, `0.00` en `CORPORATIVO`).
3. Asociar un `station_id` perteneciente a otro propietario.
4. Generar condiciones de carrera o duplicados simultáneos en `PENDIENTE` / `ACTIVA`.

### Propuesta SQL separada (NO ejecutada automáticamente)

```sql
-- ============================================================================
-- PROPUESTA DE ENDURECIMIENTO RLS Y UNICIDAD PARA public.subscriptions (HU-03)
-- Coordinar con el equipo antes de aplicar en Supabase / supabase/schema.sql
-- ============================================================================

-- 1. Reemplazar política INSERT para validar rol, estado inicial, precio oficial,
--    fechas y propiedad real de station_id en base de datos.
DROP POLICY IF EXISTS "subscriptions_insert_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own_or_admin"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      user_id = auth.uid()
      AND ends_at IS NULL
      AND (
        (plan = 'GRATUITO' AND price_pen = 0.00 AND status = 'ACTIVA')
        OR (plan = 'BASICO' AND price_pen = 10.00 AND status = 'PENDIENTE')
        OR (plan = 'PRO' AND price_pen = 21.00 AND status = 'PENDIENTE')
        OR (plan = 'CORPORATIVO' AND price_pen = 39.00 AND status = 'PENDIENTE')
      )
      AND (
        station_id IS NULL
        OR (
          EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'ADMIN_GRIFO'
          )
          AND EXISTS (
            SELECT 1
            FROM public.gas_stations gs
            WHERE gs.id = station_id
              AND gs.owner_id = auth.uid()
          )
        )
      )
    )
  );

-- 2. Índices únicos parciales para prevenir duplicados por condición de carrera
--    (un solo plan PENDIENTE y un solo plan ACTIVA por usuario + alcance).
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_one_pending_per_scope
  ON public.subscriptions (
    user_id,
    COALESCE(station_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE status = 'PENDIENTE';

CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_one_active_per_scope
  ON public.subscriptions (
    user_id,
    COALESCE(station_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE status = 'ACTIVA';
```

---

## 4. Procedimiento de pruebas funcionales con Supabase real

### Prerrequisitos
- Proyecto Supabase con [`supabase/schema.sql`](../supabase/schema.sql) aplicado.
- Archivo `.env.local` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Tres cuentas de prueba dedicadas en Supabase (`CONDUCTOR`, `ADMIN_GRIFO` con al menos 1 grifo propio en `gas_stations`, y `SUPER_ADMIN`).
- Servidor corriendo en local (`npm run dev` o `npm run start`).

### Escenario A — Visitante sin sesión
1. Abrir `/suscripciones` en escritorio (`1280px`) y móvil (`390px`).
2. Verificar que se muestren los 4 planes (`GRATUITO`, `BASICO`, `PRO`, `CORPORATIVO`) con sus precios en `S/ XX.XX`, etiquetas `Próximo módulo` en beneficios futuros y sin desbordamiento horizontal.
3. Pulsar **"Inicia sesión para elegir"** y confirmar redirección a `/login?next=/suscripciones`.

### Escenario B — Cuenta `CONDUCTOR`
1. Iniciar sesión como `CONDUCTOR` y abrir `/suscripciones`.
2. Verificar estado inicial sin plan activo y que **no** aparece el selector de estaciones.
3. Pulsar **"Activar Plan Gratuito"** → confirmar.
   - **Esperado**: Registro en `public.subscriptions` con `plan = 'GRATUITO'`, `price_pen = 0.00`, `status = 'ACTIVA'`, `ends_at = null`. El bloque **Tu plan activo actual** muestra el plan y fecha de inicio.
4. Intentar activar nuevamente `GRATUITO` → el botón cambia a **"Plan vigente"** (y en servidor se bloquea duplicado).
5. Solicitar `PRO` → confirmar.
   - **Esperado**: Registro con `plan = 'PRO'`, `price_pen = 21.00`, `status = 'PENDIENTE'`, `ends_at = null`. Aparece en **Solicitudes en revisión** con nota de inicio de vigencia tras aprobación.
6. Verificar que los botones de los demás planes quedan bloqueados (`Solicitud en revisión activa`).

### Escenario C — Cuenta `ADMIN_GRIFO`
1. Iniciar sesión como `ADMIN_GRIFO` con al menos 1 estación propia (`owner_id = auth.uid()`).
2. Abrir `/admin-grifo` y usar la pestaña **"Planes de Suscripción"** hacia `/suscripciones`.
3. Verificar que el selector **"Vincular a una de mis estaciones"** lista únicamente estaciones propias del usuario.
4. Seleccionar una estación propia y solicitar `BASICO` (`S/ 10.00`).
   - **Esperado**: Registro con `station_id` de la estación propia, `status = 'PENDIENTE'`, `ends_at = null`.
5. **Prueba negativa de propiedad**: Mediante inspección de red/DevTools o llamada controlada, enviar un `stationId` perteneciente a otro usuario (`owner_id != auth.uid()`).
   - **Esperado**: `requestSubscriptionPlanAction` rechaza con *"La estación seleccionada no existe o no pertenece a tu cuenta"*.

### Escenario D — Aislamiento RLS y cuenta `SUPER_ADMIN`
1. Iniciar sesión como `CONDUCTOR` o `ADMIN_GRIFO` y verificar en `/suscripciones` que **no** se muestra el bloque *Visibilidad Global RLS* y solo aparecen registros propios en el historial.
2. Iniciar sesión como `SUPER_ADMIN` y abrir `/suscripciones`.
   - **Esperado**: Se muestra la sección **"Visibilidad Global RLS (Solo SUPER_ADMIN)"** con el total de registros de la plataforma y las suscripciones creadas en los escenarios B y C, validando `subscriptions_select_own_or_admin`.
