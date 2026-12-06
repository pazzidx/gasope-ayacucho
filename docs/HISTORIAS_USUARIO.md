# Historias de Usuario — GASOPE Ayacucho

Plataforma web *mobile-first* de precios de combustible en tiempo real para los 5 distritos metropolitanos de Huamanga (**Ayacucho**, **Carmen Alto**, **San Juan Bautista**, **Jesús Nazareno** y **Andrés Avelino Cáceres Dorregaray**).

---

## Resumen de Épicas y Sprints

| Épica | Descripción |
| :--- | :--- |
| **EP-01** | Autenticación, Control de Acceso RBAC y Suscripciones |
| **EP-02** | Búsqueda, Comparación de Precios, Rutas OSRM y Comunidad |
| **EP-03** | Gestión de Estaciones de Servicio (`ADMIN_GRIFO`) |
| **EP-04** | Administración Global (`SUPER_ADMIN`) y Monetización en Ruta |

| Sprint | Historias Incluidas | Puntos Totales |
| :--- | :--- | :---: |
| **Sprint 1 / Release 1** | `HU-01`, `HU-02`, `HU-04`, `HU-05` | **23 pts** |
| **Sprint 2** | `HU-03`, `HU-06`, `HU-07`, `HU-08`, `HU-12` | **26 pts** |
| **Sprint 3** | `HU-09`, `HU-10`, `HU-11` | **13 pts** |
| **Total** | **12 Historias de Usuario** | **62 pts** |

---

## Sprint 1 / Release 1 (23 pts)

### `HU-01` — Registro e inicio de sesión multirol (Google y Correo)
- **Código Jira**: `GAS-9`
- **Épica**: `EP-01`
- **Puntos de Historia**: `5`
- **Historia**: Como usuario de GASOPE Ayacucho (conductor o administrador de grifo), quiero registrarme e iniciar sesión con Google o correo electrónico y contraseña para acceder a funciones personalizadas según mi perfil.
- **Criterios de Aceptación**:
  1. La pantalla de autenticación es *mobile-first*, en español (Perú), y ofrece acceso mediante **Correo/Contraseña** y **Google OAuth** con Supabase Auth.
  2. Al registrarse un usuario nuevo en `auth.users`, el trigger `handle_new_user()` crea automáticamente su registro en `public.profiles` con rol inicial `CONDUCTOR`.
  3. Los formularios validan correo, contraseña mínima y campos obligatorios con `zod` antes de invocar a Supabase.
  4. Un usuario autenticado puede cerrar sesión de forma segura y la sesión persiste mediante `@supabase/ssr` (`src/lib/supabase/client.ts` y `src/lib/supabase/server.ts`).
  5. Si ocurre un error de credenciales o de OAuth, se muestra un mensaje claro en español sin exponer detalles internos.
- **Tablas relacionadas**: `auth.users`, `public.profiles`.

---

### `HU-02` — Control de acceso por roles (`CONDUCTOR`, `ADMIN_GRIFO`, `SUPER_ADMIN`)
- **Código Jira**: `GAS-10`
- **Épica**: `EP-01`
- **Puntos de Historia**: `5`
- **Historia**: Como plataforma, quiero restringir las rutas y acciones según el rol del usuario (`CONDUCTOR`, `ADMIN_GRIFO`, `SUPER_ADMIN`) para proteger los paneles administrativos y la integridad de los datos.
- **Criterios de Aceptación**:
  1. `src/middleware.ts` verifica la sesión activa y consulta el `role` del usuario autenticado antes de permitir el ingreso a rutas protegidas (`/admin-grifo/*`, `/super-admin/*`, `/perfil/*`).
  2. Un usuario sin sesión que intenta ingresar a una ruta privada es redirigido a `/login`.
  3. Un `CONDUCTOR` no puede acceder al panel de `ADMIN_GRIFO` ni al de `SUPER_ADMIN`; si lo intenta, es redirigido a su vista autorizada o a una pantalla de acceso denegado.
  4. Un `ADMIN_GRIFO` solo puede visualizar y editar información de grifos donde `owner_id = auth.uid()`, respaldado por políticas RLS en PostgreSQL.
  5. Solo el `SUPER_ADMIN` puede acceder a las rutas de auditoría global, aprobación de grifos y gestión de publicidad.
- **Tablas y enums relacionados**: `public.profiles`, `user_role`.

---

### `HU-04` — Ubicación GPS y selector por los 5 distritos de Huamanga
- **Código Jira**: `GAS-12`
- **Épica**: `EP-02`
- **Puntos de Historia**: `5`
- **Historia**: Como conductor en Ayacucho, quiero detectar mi ubicación por GPS o seleccionar manualmente uno de los 5 distritos metropolitanos de Huamanga para ver estaciones cercanas a mi zona.
- **Criterios de Aceptación**:
  1. El selector de ubicación incluye exactamente los 5 distritos metropolitanos de Huamanga: **Ayacucho**, **Carmen Alto**, **San Juan Bautista**, **Jesús Nazareno** y **Andrés Avelino Cáceres Dorregaray**, además de la opción "Todos los distritos".
  2. El botón **"Usar mi GPS"** solicita geolocalización del navegador (`navigator.geolocation`), centra la búsqueda en las coordenadas del usuario y calcula distancias reales mediante PostGIS (`location GEOGRAPHY(Point, 4326)`).
  3. Si el usuario deniega permisos de GPS o no hay señal, la interfaz realiza fallback fluido al selector manual por distrito sin bloquear la navegación.
  4. Si el usuario está autenticado, puede guardar su distrito preferido en `public.profiles.preferred_district`.
- **Tablas relacionadas**: `public.gas_stations`, `public.profiles`.

---

### `HU-05` — Comparador de precios en vivo, filtros y mapa Leaflet con ruta OSRM
- **Código Jira**: `GAS-13`
- **Épica**: `EP-02`
- **Puntos de Historia**: `8`
- **Historia**: Como conductor, quiero comparar precios en vivo por tipo de combustible, filtrar por distrito o disponibilidad y trazar la ruta en un mapa interactivo para elegir el grifo más conveniente.
- **Criterios de Aceptación**:
  1. Se muestra un listado ordenado por menor precio (`S/ XX.XX`) o menor distancia, filtrable por combustible (`REGULAR`, `PREMIUM`, `DIESEL`, `GLP`, `GNV`), distrito y disponibilidad en stock (`in_stock = true`).
  2. Solo se muestran estaciones con estado `APROBADO`.
  3. Los cambios de precios y stock en `public.fuel_prices` se reflejan en tiempo real mediante **Supabase Realtime** sin recargar la página.
  4. El mapa interactivo con `react-leaflet` + OpenStreetMap se renderiza exclusivamente en cliente (`ssr: false`) y muestra marcadores de los grifos con su precio destacado en `S/ XX.XX`.
  5. Al seleccionar un grifo y presionar **"Cómo llegar"**, se consulta **OSRM** para trazar la polilínea de ruta desde el origen del usuario hasta el grifo, mostrando distancia aproximada (km) y tiempo estimado (min).
- **Tablas y enums relacionados**: `public.gas_stations`, `public.fuel_prices`, `fuel_type`, `station_status`.

---

## Sprint 2 (26 pts)

### `HU-03` — Planes de suscripción
- **Código Jira**: `GAS-11`
- **Épica**: `EP-01`
- **Puntos de Historia**: `5`
- **Historia**: Como administrador de grifo o usuario avanzado, quiero visualizar y seleccionar planes de suscripción para habilitar funcionalidades comerciales y de posicionamiento en la plataforma.
- **Criterios de Aceptación**:
  1. Se muestra una vista *mobile-first* comparativa de los planes definidos en `subscription_plan` (`GRATUITO`, `BASICO`, `PRO`, `CORPORATIVO`) con beneficios y precios en Soles (`S/ XX.XX`).
  2. El usuario autenticado puede consultar su suscripción vigente (`status = 'ACTIVA'`), fecha de inicio (`starts_at`) y fecha de vencimiento (`ends_at`).
  3. La solicitud o cambio de plan se valida con `zod` y registra el registro correspondiente en `public.subscriptions`.
  4. Las políticas RLS garantizan que cada usuario solo consulte sus propias suscripciones, salvo el `SUPER_ADMIN`.
- **Tablas y enums relacionados**: `public.subscriptions`, `subscription_plan`.

---

### `HU-06` — Confirmación comunitaria de precios con anti-spam de 6h
- **Código Jira**: `GAS-15`
- **Épica**: `EP-02`
- **Puntos de Historia**: `5`
- **Historia**: Como conductor, quiero confirmar si el precio publicado por un grifo coincide con el surtidor o reportar una variación para mantener la confiabilidad de los precios en Ayacucho.
- **Criterios de Aceptación**:
  1. Un `CONDUCTOR` autenticado puede confirmar o reportar el precio de un combustible específico (`fuel_type`) de un grifo aprobado, indicando `is_accurate` y `reported_price` (`NUMERIC(6,2)`).
  2. Existe una regla anti-spam de **6 horas**: un mismo usuario no puede registrar más de una confirmación para la misma combinación `(station_id, fuel_type)` dentro de una ventana de 6 horas.
  3. El bloqueo anti-spam de 6 horas se valida tanto en interfaz/servidor como en la base de datos (política RLS / función de validación), mostrando al usuario el tiempo restante si intenta repetir antes de tiempo.
  4. En la tarjeta del grifo se visualiza la cantidad de confirmaciones recientes y la última fecha de verificación comunitaria.
- **Tablas relacionadas**: `public.price_confirmations`, `public.fuel_prices`, `public.gas_stations`.

---

### `HU-07` — Calculadora rápida de ahorro en soles/galones
- **Código Jira**: `GAS-16`
- **Épica**: `EP-02`
- **Puntos de Historia**: `3`
- **Historia**: Como conductor, quiero calcular rápidamente cuántos galones obtengo por un monto en soles (o cuánto ahorro eligiendo el grifo más barato frente al más caro) para optimizar mi presupuesto diario.
- **Criterios de Aceptación**:
  1. La calculadora soporta dos modos de entrada validados con `zod`:
     - **Por presupuesto en Soles (`S/ XX.XX`)**: calcula los galones estimados en el grifo elegido y los galones adicionales frente al precio promedio/máximo del distrito.
     - **Por cantidad de galones**: calcula el costo total en `S/ XX.XX` y el ahorro neto en soles frente a la opción más cara del filtro actual.
  2. Funciona de manera instantánea en cliente usando los precios vigentes en tiempo real de `public.fuel_prices` para el combustible seleccionado (`REGULAR`, `PREMIUM`, `DIESEL`, `GLP`, `GNV`).
  3. Todos los resultados monetarios se formatean como `S/ XX.XX` y los galones con precisión clara de 2 decimales.
- **Tablas relacionadas**: `public.fuel_prices`, `public.gas_stations`.

---

### `HU-08` — Panel de `ADMIN_GRIFO` para precios y stock en tiempo real
- **Código Jira**: `GAS-17`
- **Épica**: `EP-03`
- **Puntos de Historia**: `5`
- **Historia**: Como `ADMIN_GRIFO`, quiero actualizar en segundos los precios por combustible y el estado de stock de mi estación para atraer conductores con información veraz en tiempo real.
- **Criterios de Aceptación**:
  1. El panel está protegido para rol `ADMIN_GRIFO` y muestra únicamente las estaciones donde `owner_id = auth.uid()`.
  2. Si el grifo aún está en estado `PENDIENTE` o `RECHAZADO`, se informa claramente el estado de revisión y el motivo (`rejection_reason`) si aplica.
  3. Permite registrar y actualizar el precio (`NUMERIC(6,2)` > 0) y disponibilidad (`in_stock`) para cada combustible (`REGULAR`, `PREMIUM`, `DIESEL`, `GLP`, `GNV`), validando con `zod`.
  4. Al guardar, se actualiza `updated_by` y `updated_at` en `public.fuel_prices`, disparando la actualización en vivo vía Supabase Realtime para todos los conductores.
- **Tablas relacionadas**: `public.gas_stations`, `public.fuel_prices`.

---

### `HU-12` — Panel de `SUPER_ADMIN` para aprobación de grifos por RUC, auditoría y suscripciones
- **Código Jira**: `GAS-21`
- **Épica**: `EP-04`
- **Puntos de Historia**: `8`
- **Historia**: Como `SUPER_ADMIN`, quiero revisar solicitudes de registro de grifos validando su RUC de 11 dígitos, auditar reportes de precios y gestionar suscripciones para asegurar la legalidad y calidad de la plataforma.
- **Criterios de Aceptación**:
  1. El panel exclusivo de `SUPER_ADMIN` lista los grifos agrupados por `station_status` (`PENDIENTE`, `APROBADO`, `RECHAZADO`, `SUSPENDIDO`) mostrando su `ruc` (11 dígitos), distrito y propietario.
  2. El `SUPER_ADMIN` puede aprobar (`APROBADO`), rechazar (`RECHAZADO` con `rejection_reason` obligatorio) o suspender (`SUSPENDIDO`) un grifo, registrando `reviewed_by` y `reviewed_at`.
  3. Al aprobar un grifo, el sistema habilita su visibilidad pública inmediata y opcionalmente promueve/mantiene el rol `ADMIN_GRIFO` del propietario.
  4. Incluye vista de auditoría reciente de confirmaciones comunitarias (`price_confirmations`) con discrepancias de precio y un módulo para activar, renovar o cancelar `subscriptions`.
- **Tablas relacionadas**: `public.gas_stations`, `public.profiles`, `public.price_confirmations`, `public.subscriptions`.

---

## Sprint 3 (13 pts)

### `HU-09` — Ofertas Flash con vigencia temporal y servicios del grifo
- **Código Jira**: `GAS-18`
- **Épica**: `EP-03`
- **Puntos de Historia**: `5`
- **Historia**: Como `ADMIN_GRIFO`, quiero publicar ofertas flash con fecha/hora de expiración y detallar los servicios adicionales de mi estación para incrementar el flujo de conductores en horarios estratégicos.
- **Criterios de Aceptación**:
  1. El `ADMIN_GRIFO` puede activar/desactivar servicios del grifo guardados en `gas_stations.services` (ej. aire comprimido, minimarket, baño, lavado, Yape/Plin, tarjeta).
  2. Puede crear ofertas flash en `public.flash_offers` especificando título, descripción, combustible opcional, monto de descuento o precio promocional (`S/ XX.XX`), `starts_at` y `expires_at` (`expires_at > starts_at`), validado con `zod`.
  3. Los conductores solo visualizan ofertas activas (`is_active = true`) dentro de su ventana vigente (`NOW() BETWEEN starts_at AND expires_at`) con indicador de tiempo restante.
  4. Una vez expirada la oferta, deja de mostrarse automáticamente en el comparador público.
- **Tablas relacionadas**: `public.flash_offers`, `public.gas_stations`.

---

### `HU-10` — Insignia Sello Grifo Transparente y generador de QR físico
- **Código Jira**: `GAS-19`
- **Épica**: `EP-03`
- **Puntos de Historia**: `3`
- **Historia**: Como `ADMIN_GRIFO` verificado, quiero obtener la insignia "Sello Grifo Transparente" y generar un código QR descargable para colocarlo en mis surtidores y permitir que los conductores verifiquen y confirmen precios al instante.
- **Criterios de Aceptación**:
  1. Los grifos con `is_transparent_sealed = true` muestran de forma destacada la insignia **"Sello Grifo Transparente"** tanto en la lista comparadora como en el mapa.
  2. El panel del `ADMIN_GRIFO` genera en cliente un código QR utilizando `qrcode.react` apuntando a la ruta pública directa del grifo (usando `qr_code_token` o `id` de la estación).
  3. El administrador puede previsualizar el cartel imprimible con el nombre del grifo, distrito, insignia y botón para descargar/imprimir el QR en alta nitidez.
  4. Al escanear el QR, el conductor aterriza directamente en la ficha del grifo en móvil para ver precios vigentes o confirmar el precio (`HU-06`).
- **Tablas relacionadas**: `public.gas_stations`.

---

### `HU-11` — Publicidad geolocalizada en ruta para talleres y autopartes en radio de 1.5 km
- **Código Jira**: `GAS-20`
- **Épica**: `EP-04`
- **Puntos de Historia**: `5`
- **Historia**: Como `SUPER_ADMIN` y conductor en ruta, quiero gestionar y visualizar anuncios geolocalizados de talleres mecánicos y tiendas de autopartes dentro de un radio de 1.5 km respecto a la ubicación o ruta del usuario.
- **Criterios de Aceptación**:
  1. El `SUPER_ADMIN` puede crear, editar, activar/desactivar anuncios en `public.route_ads` especificando nombre del negocio, categoría (`TALLER`, `AUTOPARTES`, `LLANTERIA`, `LUBRICENTRO`, `OTRO`), distrito de Huamanga, coordenadas (`location GEOGRAPHY(Point, 4326)`), vigencia y radio (`1500` metros por defecto).
  2. Al consultar un grifo o trazar una ruta en el mapa, se consultan con PostGIS (`ST_DWithin`) los anuncios activos dentro de un radio máximo de **1.5 km (1500 m)** respecto al punto de referencia del conductor o del grifo destino.
  3. Los anuncios se muestran de forma no intrusiva y claramente etiquetados como **"Comercio cercano / Publicidad en ruta"** con distancia y botón de contacto o mapa.
  4. Solo anuncios con `is_active = true` y dentro de su fecha de vigencia son visibles públicamente.
- **Tablas relacionadas**: `public.route_ads`.
