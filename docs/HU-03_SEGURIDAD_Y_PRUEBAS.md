# HU-03 (`GAS-11`) — Seguridad RLS, Coordinación `HU-12` y Guía de Pruebas

Este documento registra el diagnóstico, el cambio preparado en `supabase/schema.sql` y las pruebas de **HU-03 (`GAS-11`): Planes de suscripción**.

---

## Propuesta de ajuste de HU-03 para revisión del equipo

**Historia propuesta.** Como administrador de un grifo de Huamanga, quiero comparar los planes para grifos, consultar su vigencia y solicitar el que me convenga, para gestionar las funciones comerciales de mi cuenta o estación.

- `CONDUCTOR` accede gratis a las funciones de conducción disponibles, sin alta de suscripción. Si llega a `/suscripciones`, recibe una explicación y puede consultar el historial anterior en modo lectura.
- `ADMIN_GRIFO` puede activar Gratuito sin estación aprobada. Básico, Pro y Corporativo requieren seleccionar una estación propia en estado `APROBADO` y se registran en revisión. Cada solicitud de pago corresponde a una estación. Los precios siguen en S/ 0.00, S/ 10.00, S/ 21.00 y S/ 39.00.
- `SUPER_ADMIN` supervisa las solicitudes con las operaciones de HU-12. El autoservicio requiere que el solicitante y el titular sean la misma cuenta de `ADMIN_GRIFO`.
- La comparación sigue siendo pública en `/suscripciones`. Cada titular puede leer su propio historial y `SUPER_ADMIN` tiene lectura global. Las altas directas están sujetas a los mismos requisitos de rol, precio, titularidad, estado inicial y duplicados.

El rol `ADMIN_GRIFO` se puede elegir al registrarse. La aprobación de una estación propia es un requisito independiente para solicitar planes pagados. Gratuito sigue disponible durante la revisión del grifo. Corporativo se solicita para una sola estación y sus funciones futuras se identifican como «Próximamente».

---

## 1. Ejecución de pruebas unitarias

Las pruebas unitarias viven en [`tests/subscriptions.test.mjs`](../tests/subscriptions.test.mjs) y utilizan `node:test` + `node:assert/strict` (sin dependencias adicionales).

```bash
node --test tests/subscriptions.test.mjs
```

Cobertura incluida:
- Catálogo centralizado de planes y precios MVP provisionales (`GRATUITO` `S/ 0.00`, `BASICO` `S/ 10.00`, `PRO` `S/ 21.00`, `CORPORATIVO` `S/ 39.00`).
- Formato monetario `S/ XX.XX` y estados iniciales (`ACTIVA` solo para `GRATUITO`; `PENDIENTE` para planes pagados).
- Cálculo de **1 mes calendario exacto** al aprobar (`calculateApprovedSubscriptionPeriod`, incluyendo fin de mes en años bisiestos y no bisiestos). Las fechas iniciales las verifica la integración con PostgreSQL.
- Validación `zod` de entradas válidas e inválidas (`plan`, `stationId`).
- Autorización de los cuatro planes por rol, rechazo de campos reservados al servidor y prevención de duplicados para cuentas y estaciones.

---

## 2. Coordinación de vigencia definitiva con `HU-12` (`GAS-21`)

Para que el usuario no pierda días mientras su solicitud espera revisión:
1. **En `HU-03` (al solicitar un plan pagado)**: se registra con `status = 'PENDIENTE'`. PostgreSQL asigna `starts_at = NOW()` (fecha de solicitud) y `ends_at = NULL`.
2. **En `HU-12` (al aprobar por `SUPER_ADMIN`)**: al cambiar `status` de `'PENDIENTE'` a `'ACTIVA'`, el panel de `SUPER_ADMIN` debe fijar:
   - `starts_at = NOW()` (fecha efectiva de aprobación)
   - `ends_at = addExactCalendarMonths(approvedAt, 1)` usando `calculateApprovedSubscriptionPeriod(plan, approvedAt)` exportada en [`src/lib/subscriptions/plans.ts`](../src/lib/subscriptions/plans.ts).

---

## 3. Diagnóstico y parches aplicados en Supabase compartido

El responsable del proyecto confirmó la aplicación de los tres parches y las seis políticas RLS de `subscriptions` en la auditoría posterior. Los resultados funcionales compartidos se detallan en la sección 5.

La carga del historial y la lectura previa al alta consultan `public.subscriptions` mediante PostgREST con la sesión de Supabase del usuario. Si PostgreSQL responde `42501: permission denied for table subscriptions` en un `SELECT`, el rol de la solicitud carece del privilegio efectivo de lectura. PostgreSQL evalúa el privilegio de la tabla antes de que RLS determine qué filas devuelve. Una consulta exitosa con cero filas puede representar un historial vacío. [Guía de permisos y RLS de Supabase](https://supabase.com/docs/guides/api/securing-your-api)

Con `CONDUCTOR` autenticado, el log de `getUserSubscriptionsOverview.subscriptions` registró HTTP 403, código `42501`, mensaje `permission denied for table subscriptions` y la sugerencia `GRANT SELECT ON public.subscriptions TO authenticated`. La sugerencia identifica el rol que PostgREST aplicó y confirma que el cliente SSR envió la sesión. Con el rol `anon`, las sondas anteriores devolvieron HTTP 401 y PostgREST identificó el privilegio faltante para `anon`.

El primer formato del log dejaba `{}` en el archivo de desarrollo. El formato actual conserva en una sola línea la operación, el estado HTTP y el código. Para errores de permisos reconoce únicamente el objeto y el `GRANT` de las tablas de esta historia. La petición autenticada se reprodujo con este formato.

### Diagnóstico de solo lectura en el Editor SQL

La auditoría ejecutada por el responsable del proyecto confirmó diez columnas de `subscriptions`, las tres políticas esperadas y RLS habilitado (`forced = false`). `authenticated` tenía `USAGE` en `public` y `EXECUTE` en `is_super_admin()`. Los permisos `SELECT` e `INSERT` de `subscriptions`, y la lectura de `profiles.id`, `profiles.role`, `gas_stations.id` y `gas_stations.owner_id` devolvieron `false`.

La auditoría actual también muestra los permisos por columna para la solicitud, el selector y las políticas de lectura de las tablas dependientes. Su salida sirve para revisar el estado antes y después de la aplicación manual. [gas-11-subscriptions-audit.sql](../supabase/gas-11-subscriptions-audit.sql)

### Parche base aplicado

El responsable del proyecto informó que aplicó el parche base y que la auditoría posterior confirmó los permisos esperados con RLS habilitado. También registró una solicitud `PRO` por S/ 21.00 como `CONDUCTOR`, la vio en `PENDIENTE` y observó HTTP 200 en GET y POST de `/suscripciones`. [gas-11-subscriptions-patch.sql](../supabase/gas-11-subscriptions-patch.sql)

- Concede a `authenticated` `SELECT (id, role, full_name)` en `profiles`. HU-03 verifica el rol desde el perfil y usa el nombre mostrado en la página. La política existente limita esta lectura al titular o a `SUPER_ADMIN`. Si no se puede verificar el rol, la pantalla lo indica y bloquea el envío de nuevas solicitudes.
- Concede `SELECT (id, owner_id, name, district, status, created_at)` en `gas_stations` a `authenticated`. HU-03 usa `owner_id` para filtrar por titular, `created_at` para ordenar y los otros campos para mostrar las opciones. La política existente permite leer estas columnas en estaciones aprobadas, propias o accesibles a `SUPER_ADMIN`. El RUC, el teléfono y el token QR quedan fuera del permiso otorgado.
- Concede `SELECT` en `subscriptions` para el historial, la comprobación previa y `INSERT … RETURNING`. La política limita las filas al titular o a `SUPER_ADMIN`. Concede `INSERT` solo en `user_id`, `station_id`, `plan`, `price_pen`, `status`, `starts_at` y `ends_at`. PostgreSQL asigna por defecto `id`, `created_at` y `updated_at`.
- Valida en RLS la combinación de plan, precio provisional, estado inicial y vencimiento. Si la solicitud vincula una estación, exige el rol `ADMIN_GRIFO` del perfil y la titularidad de esa estación. Las Server Actions conservan la validación Zod y sus mensajes de negocio.
- El trigger serializa las altas de un mismo titular bajo el aislamiento `READ COMMITTED` que usa PostgREST por defecto. Comprueba duplicados vigentes y solicitudes pendientes en el mismo alcance. Permite solicitar un plan pagado mientras se usa `GRATUITO` y permite volver a solicitar un plan tras el vencimiento.
- La activación de planes pagados corresponde a HU-12. El bloque mantiene su política de actualización para `SUPER_ADMIN`.

### Parche de endurecimiento de fechas

El parche base autorizaba a `authenticated` a incluir `starts_at` al insertar. RLS exigía `ends_at = NULL` en una solicitud propia ordinaria, pero no sujetaba `starts_at` al reloj de la base. La Server Action prepara el precio y estado desde el catálogo y ahora omite ambas fechas. El nuevo parche revoca el permiso de insertar ambas columnas y valida que el rol tampoco lo conserve de forma efectiva por otros grants. Una solicitud para la propia cuenta, incluso la de `SUPER_ADMIN`, queda sujeta a la validación de precio y a la protección de duplicados. La vía administrativa explícita para registrar a nombre de otra cuenta se mantiene. [gas-11-subscriptions-hardening.sql](../supabase/gas-11-subscriptions-hardening.sql)

La auditoría del endurecimiento comprueba `subscriptions_select = true`, `subscriptions_request_columns_insert = true`, `subscriptions_starts_at_insert = false`, `subscriptions_ends_at_insert = false` y `rls.enabled = true`. El indicador `subscriptions_insert` corresponde al privilegio sobre toda la tabla. [gas-11-subscriptions-audit.sql](../supabase/gas-11-subscriptions-audit.sql)

La política de lectura de `gas_stations` incluye las estaciones aprobadas. El permiso de columna otorgado por el parche base permite que un usuario autenticado lea también el `owner_id` de esas estaciones. Revocarlo ahora afectaría las consultas de `/admin-grifo`, que lo usan para filtrar. La propuesta para coordinar con GAS-10 es migrar las consultas de gestión a una operación autenticada que filtre por `auth.uid()` y devuelva solo los campos requeridos. Después de migrar los consumidores, retirar el acceso directo a `owner_id` y comprobar por PostgREST que otra cuenta no pueda obtenerlo.

### Parche incremental de roles comerciales

El tercer parche restringe el alta a `ADMIN_GRIFO` para su propia cuenta y elimina la excepción de altas de terceros para `SUPER_ADMIN`. Prepara las restricciones que HU-12 deberá respetar al activar, renovar o cerrar suscripciones, incluido el cierre de registros legados. La solicitud PRO del conductor sigue en el historial con el estado que tenía antes de la migración. [Parche de roles](../supabase/gas-11-subscriptions-commercial-roles.sql)

Las políticas `subscriptions_grifo_self_service`, `subscriptions_paid_approved_station` y `subscriptions_eligible_management_target` son restrictivas. Sus condiciones se combinan con las políticas permisivas y siguen vigentes si alguien reemplaza solo una política permisiva. Los dos archivos anteriores también rechazan la presencia de la nueva política de alta, por lo que ejecutarlos otra vez aborta antes de restaurar permisos. El trigger conserva el bloqueo por titular y consulta duplicados solo para solicitantes elegibles.

#### Permisos y transiciones reservados para HU-12

`CANCELADA` y `VENCIDA` están contemplados en el `CHECK` de `subscriptions.status`. La auditoría muestra la definición y validación de esa restricción en el entorno consultado. `subscriptions_eligible_management_target` limita filas y estados, pero no compara el precio, el titular ni la estación antes y después de un `UPDATE`. El parche aborta si `authenticated` tiene cualquier permiso efectivo de `UPDATE`, incluso por columna o por un grant heredado. Los tres parches de HU-03 no otorgan ese permiso.

Para HU-12, la opción preferida es conservar el bloqueo de `UPDATE` directo y autorizar únicamente la ejecución de una operación administrativa que verifique el rol y la transición. Las columnas que necesita para gestionar vigencia son `status`, `starts_at` y `ends_at`. Precio, titular y estación quedan fuera de esa operación. Al aprobar o renovar un plan pagado se debe comprobar otra vez que la estación sigue aprobada y pertenece al titular. Al cambiar un plan, HU-12 debe tomar el mismo bloqueo por titular que el alta y resolver el plan activo y el nuevo en una sola transacción, con un solo plan pagado vigente por estación. El trigger de HU-03 solo protege inserciones. El tratamiento de Gratuito, de los planes expirados y de los que ya estaban vigentes al suspenderse o transferirse una estación corresponde al equipo de HU-12.

#### Origen del rol comercial

HU-03 consulta `profiles.role`. El registro existente admite elegir `ADMIN_GRIFO` durante los primeros diez minutos. Ese rol habilita Gratuito. Para solicitar un plan pagado, la estación indicada debe ser propia y estar aprobada. La auditoría compartida confirmó que `authenticated` puede leer `gas_stations.status` y carece de permiso directo para insertarlo o actualizarlo. El tercer parche verifica esos permisos y que RLS siga activo en la tabla de estaciones. El registro multirol se conserva.

#### Orden de aplicación para otros entornos

1. Confirmar con la auditoría que el proyecto tiene el parche base, conserva `SELECT` y puede insertar las columnas de solicitud. Desplegar la versión de la acción que omite `starts_at` y `ends_at`.
2. Aplicar el parche de fechas si aún faltan sus restricciones. A continuación, ejecutar íntegro `gas-11-subscriptions-commercial-roles.sql`. Coordinar este último paso con el despliegue de la interfaz por rol para acortar la transición.
3. Repetir la auditoría. Confirmar `rls.enabled = true`, `subscriptions_request_columns_insert = true`, ambos permisos de inserción de fechas en `false`, `subscriptions_any_column_update = false` y las tres políticas restrictivas: `subscriptions_grifo_self_service`, `subscriptions_paid_approved_station` y `subscriptions_eligible_management_target`. Confirmar RLS activo en `gas_stations`, `gas_stations_status_select = true` y `gas_stations_status_insert` y `gas_stations_status_update` en `false`. Consultar el historial para comprobar que el PRO legado conserva su estado.
4. Repetir las pruebas de navegador y las negativas por REST con cuentas de una instancia de prueba. Una vez aprobada la aplicación del esquema compartido, verificar en esa instancia la lectura y el rechazo de altas para conductor. Reservar las pruebas de alta real para cuentas y datos autorizados. [Auditoría](../supabase/gas-11-subscriptions-audit.sql) · [Parche de fechas](../supabase/gas-11-subscriptions-hardening.sql) · [Parche de roles](../supabase/gas-11-subscriptions-commercial-roles.sql)

---

## 4. Procedimiento de pruebas funcionales con Supabase real

### Prerrequisitos
- Proyecto Supabase con [`supabase/schema.sql`](../supabase/schema.sql) aplicado.
- Archivo `.env.local` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Tres cuentas de prueba dedicadas en Supabase (`CONDUCTOR`, `ADMIN_GRIFO` con al menos 1 grifo propio en `gas_stations`, y `SUPER_ADMIN`).
- Servidor corriendo en local (`npm run dev` o `npm run start`).

### Escenario A — Visitante sin sesión
1. Abrir `/suscripciones` en escritorio (`1280px`) y móvil (`390px`).
2. Verificar que se muestren los 4 planes (`GRATUITO`, `BASICO`, `PRO`, `CORPORATIVO`) con sus precios en `S/ XX.XX`, etiquetas `Próximamente` en beneficios futuros y sin desbordamiento horizontal.
3. Pulsar **"Inicia sesión para elegir"** y confirmar redirección a `/login?next=/suscripciones`.

### Escenario B — Cuenta `CONDUCTOR`
1. Iniciar sesión como `CONDUCTOR` y abrir `/suscripciones`.
2. Verificar el mensaje **Tu acceso a GASOPE es gratuito** y que Inicio y Mi perfil ofrecen la navegación habitual del conductor. La ruta directa debe omitir el selector y los controles de activación y solicitud.
3. Confirmar que la solicitud PRO anterior sigue en el historial, por S/ 21.00 y en revisión.
4. En una instancia de pruebas, intentar por PostgREST insertar cada plan con un token de `CONDUCTOR` y `station_id = null`. Se espera HTTP 403 con código `42501` para los cuatro, sin alta. Repetir para `SUPER_ADMIN` en su cuenta y a nombre del conductor.

### Escenario C — Cuenta `ADMIN_GRIFO`
1. Iniciar sesión como `ADMIN_GRIFO` sin estación aprobada. Comprobar «Para solicitar un plan de pago, necesitas tener un grifo aprobado». Activar Gratuito en la cuenta y comprobar que sigue vigente tras recargar.
2. Abrir `/admin-grifo` y usar **Planes para mi grifo** hacia `/suscripciones`.
3. Verificar que **Elige una estación** lista únicamente estaciones propias del usuario y que el plan de pago se habilita al seleccionar una en estado `APROBADO`.
4. Con una cuenta de prueba que sí tiene una estación propia aprobada, seleccionarla y solicitar `BASICO` (`S/ 10.00`).
   - **Esperado**: Registro con `station_id` de la estación propia, `status = 'PENDIENTE'`, `ends_at = null`.
5. Con llamadas controladas en el entorno de pruebas, intentar los planes pagados con estación omitida, inexistente, ajena, pendiente, rechazada y suspendida. La acción debe rechazar cada caso y PostgREST debe devolver HTTP 403 (`42501`) para las inserciones directas que pasan la forma del cuerpo.
6. Comprobar que la solicitud en revisión bloquea otra en esa estación. Repetir dos solicitudes simultáneas en otra estación aprobada sin solicitudes. Debe persistir una sola.

### Escenario D — Aislamiento RLS y cuenta `SUPER_ADMIN`
1. Iniciar sesión como `CONDUCTOR` o `ADMIN_GRIFO` y verificar que el historial solo muestre registros propios y que la página reserve *Suscripciones de la plataforma* para la administración.
2. Iniciar sesión como `SUPER_ADMIN` y abrir `/suscripciones`.
   - **Esperado**: Se muestra **"Suscripciones de la plataforma"** con el total de registros y las solicitudes recientes de los escenarios B y C, validando `subscriptions_select_own_or_admin`.

---

## 5. Cierre de los criterios de aceptación de HU-03

| Criterio | Evidencia local con datos y sesiones de prueba | Validación manual reportada en Supabase compartido | Pendiente de integración |
| --- | --- | --- | --- |
| 1. Comparativa móvil de planes, beneficios y precios en soles | Chrome a 390 px verificó los tres roles sin desbordamiento y el catálogo de cuatro planes para `ADMIN_GRIFO`. Las pruebas unitarias verifican los importes y el formato en soles. | `ADMIN_GRIFO` vio los cuatro planes. El conductor accedió gratis y sin opciones de contratación. | El ancho de 390 px se verificó localmente. |
| 2. Consulta del plan activo y sus fechas | Gratuito quedó activo tras recargar. PRO persistió en revisión. Las pruebas unitarias cubren vigencia y formato de fechas. PostgREST rechazó fechas iniciales manipuladas. | Gratuito se activó sin grifo aprobado y persistió tras recargar. | Verificar el inicio y vencimiento de un plan pagado activo con el flujo de HU-12. |
| 3. Solicitud o cambio de plan validado con Zod y persistido | La Server Action rechazó 18 solicitudes con estación inválida y ocho intentos de conductor o supervisor. PostgREST rechazó 21 combinaciones de estación inválida (`42501`) y aceptó los tres planes pagados con estaciones propias aprobadas. Dos solicitudes concurrentes devolvieron `201` y `409` (`23505`). | La interfaz bloqueó los planes pagados sin grifo aprobado y permitió activar Gratuito. | Registrar una solicitud pagada con un grifo propio aprobado real. HU-12 debe verificar la transición entre planes activos. |
| 4. Lectura propia con excepción para `SUPER_ADMIN` | PostgREST confirmó lectura propia y lectura global para `SUPER_ADMIN`. PostgreSQL conservó la fila PRO legada de prueba. | La auditoría confirmó seis políticas RLS. Dos conductores verificaron aislamiento visual y el titular conservó el historial PRO anterior. | Verificar la supervisión con una cuenta real `SUPER_ADMIN` en el entorno compartido. |

La revisión final partió de los mismos permisos faltantes de la auditoría compartida. Cargó en PostgreSQL 18 local las políticas originales de las tres tablas, `is_super_admin()` y el trigger de alta de perfiles. Usó un esquema `auth` de prueba y la tabla de estaciones sin la columna geográfica, que queda fuera del parche. Dos ejecuciones del parche produjeron la misma auditoría y conservaron la fila de suscripción existente. Alterar la política de lectura de perfiles para que aceptara todas las filas hizo que el parche abortara sin conceder permisos.

La corrección comercial se probó sobre los dos parches anteriores, con usuarios y estaciones de prueba y una fila PRO legada. Se aplicó dos veces el tercer parche definitivo y se comprobó que los dos anteriores y la versión anterior del tercero abortaran al volver a ejecutarlos. Chrome usó sesiones sintéticas y la misma API PostgREST local que las pruebas HTTP.

### Dependencias para las pruebas reales restantes

- `HU-01` (`GAS-9`) cubre el registro y la sesión de cuentas. `HU-02` (`GAS-10`) protege los paneles y limita el acceso del propietario a sus grifos. `HU-08` (`GAS-17`) consume las estaciones del titular y muestra el estado de revisión. La creación y el envío de una solicitud de registro de grifo carecen de un criterio de aceptación explícito en el listado. El equipo debe asignar ese flujo o identificar el flujo existente para preparar la cuenta y el grifo de prueba.
- `HU-12` (`GAS-21`) tiene la responsabilidad explícita de revisar solicitudes de registro por RUC, aprobar, rechazar o suspender grifos y activar, renovar o cancelar suscripciones. Queda pendiente la prueba real con un grifo aprobado y una cuenta `SUPER_ADMIN`, coordinada con HU-12. [Historias de usuario](HISTORIAS_USUARIO.md)

### Comprobaciones del repositorio

- `node --test tests/subscriptions.test.mjs` · 32 aprobadas con la matriz comercial por rol y la exigencia de estación para los planes de pago. Las fechas de alta se comprueban en PostgreSQL.
- `npx tsc --noEmit` · código de salida 0.
- `npm run lint` · código de salida 0.
- `npm run build` · código de salida 0. Next.js emitió la advertencia de deprecación de `middleware.ts`.
- `git diff --check` · código de salida 0.

### Avisos heredados de Next.js 16.5.0

Se reprodujeron en una copia de `main` (`1a50d66`) con las dependencias instaladas y una sesión de prueba servida en localhost. Next.js señaló `NavbarActions` en `main:src/app/page.tsx:421` y `PerfilContent` en `main:src/app/perfil/page.tsx:214`. Los dos avisos corresponden a las líneas 443 y 222 de esta rama. El diff de esas páginas agrega enlaces de HU-03. Las rutas de autenticación y la configuración de Cache Components y Partial Prefetching coinciden con `main`.

Las dos rutas consultan la sesión dentro de `Suspense`. El SDK de Supabase usa `Date.now()` al comprobar la expiración. Durante el prerender de prefetch, Next.js 16.5 permite que `cookies()` resuelva y sigue exigiendo un límite dinámico para lecturas síncronas del reloj. Para coordinar con GAS-10, probar `await io()` antes de consultar la sesión dentro de esos límites, y migrar `middleware` a `proxy` con pruebas de sesión y acceso por rol. La ruta de suscripciones ya espera la solicitud con `connection()`. [Reloj durante el prerender](https://nextjs.org/docs/messages/next-prerender-current-time) · [Migración de middleware](https://nextjs.org/docs/messages/middleware-to-proxy)
