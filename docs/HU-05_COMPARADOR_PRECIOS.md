# HU-05 / GAS-13 — Comparador de precios

## Alcance y contexto

`/precios` es una pantalla pública y gratuita para comparar un combustible a la vez en Ayacucho, Carmen Alto, San Juan Bautista, Jesús Nazareno y Andrés Avelino Cáceres Dorregaray. El listado abre primero, con disponibilidad activada y orden por precio. La ubicación es opcional para comparar. El orden por cercanía usa distancia en línea recta. «Cómo llegar» estima la distancia y el tiempo por carretera.

Facilito permite comparar precios y consultar disponibilidad reportada por los establecimientos. GASOPE muestra la fecha de la última actualización de su propia base. Usa soles por galón para Regular, Premium, Diésel y GLP automotor, y soles por m³ para GNV vehicular comprimido. La disponibilidad de un combustible en el selector representa el catálogo de la aplicación. Un combustible sin registros publicados da una búsqueda vacía. [Consulta de precios en Facilito](https://www.gob.pe/institucion/osinergmin/pages/553-consultar-los-precios-de-combustibles-en-la-aplicacion-facilito-de-osinergmin) · [Disponibilidad en Facilito](https://www.gob.pe/institucion/osinergmin/noticias/1364565-facilito-informacion-sobre-precios-y-stock-de-combustibles-al-alcance-de-los-usuarios) · [Unidades del reporte de Osinergmin](https://www.osinergmin.gob.pe/seccion/centro_documental/hidrocarburos/SCOP/SCOP-DOCS/2026/Reporte-Mensual-Precios-Setiembre-2026.pdf#page=2)

El Censo 2025 reporta que el 92,9 % de los hogares del **departamento** de Ayacucho tiene celular y el 46,8 % dispone de conexión a Internet. Estas cifras departamentales no estiman la cobertura de datos móviles de taxistas o mototaxistas de Huamanga. Motivaron un listado usable sin mapa y avisos de reconexión que mantienen la última consulta del combustible cuando falla una actualización. Precio y cercanía son decisiones independientes, especialmente cuando el costo o el tiempo de desplazamiento importa. [INEI, resultados de Ayacucho](https://www.gob.pe/institucion/inei/noticias/1432776-inei-poblacion-del-departamento-de-ayacucho-crecio-solo-1-1-en-ocho-anos)

## Arquitectura y seguridad

- `src/app/precios/` contiene la pantalla, el listado, los filtros y el mapa. Leaflet se importa con `ssr: false` y solo cuando se abre el mapa. Se cargan los mosaicos del área visible y se conserva la atribución de OpenStreetMap. [Política de mosaicos](https://operations.osmfoundation.org/policies/tiles/)
- `src/lib/fuel-prices/` concentra el orden, las unidades, la validación de OSRM y la consulta de datos. Se consulta un combustible por vez; distrito y stock se filtran en memoria. Los filtros son reversibles sin recargar la página. Las consultas llevan un límite de tiempo y se cancelan si se cambia de combustible o se sale de la pantalla.
- `get_public_fuel_prices(fuel_type)` une `gas_stations` y `fuel_prices` y exige `status = 'APROBADO'` para cualquier invocador. La función usa un `search_path` vacío y devuelve únicamente identificador de estación, nombre, dirección, distrito, coordenadas, precio, stock y fecha. Su permiso de ejecución se limita a `anon` y `authenticated`. Los parches mantienen las políticas RLS y los permisos de las tablas existentes.
- Supabase Realtime recibe un aviso público con cuerpo vacío. El cliente espera el cierre del canal anterior al volver a la pantalla, agrupa avisos repetidos y siempre consulta la proyección para obtener precios. También reconsulta tras reconectar, al volver a la pestaña y cada minuto mientras está visible para recuperar avisos perdidos. La lectura pagina por identificador de estación para evitar saltos o duplicados por desplazamiento cuando el catálogo cambia. Un fallo del aviso se registra con SQLSTATE y deja que la escritura de precio, stock o estado se confirme. [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- `POST /api/precios/ruta` exige JSON, rechaza solicitudes de navegador marcadas como `cross-site` y valida coordenadas y área. Limita el cuerpo a 1 KiB y 2 s, y la respuesta de OSRM a 1 MiB y 6,5 s. El proveedor configurado tiene un límite de cuatro solicitudes iniciadas por segundo y cuatro simultáneas por proceso. El proveedor público solo se usa en desarrollo con una solicitud por segundo. El límite en memoria no es un cupo global ni por visitante. GASOPE envía las coordenadas solo al solicitar una ruta y no las persiste. El operador de la instancia pública informa que registra solicitudes. [API de OSRM](https://project-osrm.org/docs/v5.24.0/api/) · [Uso y privacidad de la instancia pública](https://routing.openstreetmap.de/about.html)
- El proyecto ya incluía Leaflet, React Leaflet y sus tipos. No se agregaron dependencias a la aplicación.

## Auditoría de Supabase y verificación de otros entornos

El equipo aplicó `gas-13-public-fuel-prices.sql` en Supabase compartido. La auditoría posterior confirmó la misma `baseline_fingerprint`, la ejecución de la RPC para `anon` y `authenticated`, el acceso restringido a la función de aviso y los dos triggers de GAS-13 habilitados. La validación de cierre realizó solo lecturas y una comprobación de conexión al canal de Realtime.

1. En el SQL Editor de Supabase ejecutar íntegro [el SQL de auditoría](../supabase/gas-13-public-fuel-prices-audit.sql) y guardar el JSON. Confirmar `rls_enabled` de `gas_stations` y `fuel_prices`, `realtime.send…present = true` y guardar `baseline_fingerprint`. El catálogo de publicaciones aporta evidencia de configuración. Probar el canal en navegador verifica la entrega efectiva.
2. Revisar `private_column_grants_to_review`. Los permisos efectivos heredados de Supabase dependen del proyecto. El esquema de HU-03 concede a `authenticated` lectura de `gas_stations.owner_id` para el panel y las consultas de suscripciones. RLS puede mostrar al propietario sus grifos en revisión y al supervisor los que gestiona en los endpoints de las tablas base. La proyección GAS-13 excluye los grifos sin aprobación y devuelve únicamente columnas públicas. Si la auditoría muestra permisos más amplios para RUC, teléfono, QR, revisor, motivo de rechazo o actualizador de precios, revisarlos con el equipo antes del despliegue público. Una revocación en esas tablas exige coordinar sus consumidores.
3. Con autorización, aplicar íntegro [el parche](../supabase/gas-13-public-fuel-prices.sql) y ejecutar de nuevo la auditoría. La huella debe coincidir entre ejecuciones. La función de precios debe estar presente, con `anon` y `authenticated` habilitados y `public_execute = false`. La función de notificación debe mantener esos tres accesos en falso. Ambos triggers GAS-13 deben figurar con `tgenabled = O`. El bloque está sincronizado con `supabase/schema.sql` para instalaciones nuevas.
4. Con las credenciales públicas de la aplicación, en la consola de red, inspeccionar el POST a `/rest/v1/rpc/get_public_fuel_prices`. El resultado debe contener solo `station_id, name, address, district, latitude, longitude, price, in_stock, updated_at`. Repetir la consulta con `?select=owner_id` y el mismo cuerpo para comprobar que se rechaza la columna. Con un identificador no aprobado conocido por el equipo, repetir con `?station_id=eq.<uuid>` y esperar `[]` incluso con la sesión autorizada del propietario o supervisor. Usar la solicitud propia del navegador y conservar sus encabezados en local.
5. Configurar `OSRM_BASE_URL` del lado servidor con una instancia propia o autorizada. Si el despliegue usa varias instancias, aplicar en el punto de entrada un límite compartido por visitante para `POST /api/precios/ruta` y ajustarlo a la capacidad del proveedor. Verificar «Cómo llegar» en el despliegue autorizado.

### Realtime en dos navegadores sin escrituras de prueba en el proyecto compartido

1. Abrir `/precios` en dos ventanas independientes, una anónima y otra con sesión. Elegir el mismo combustible y distrito. En las herramientas de red de ambas, abrir el WebSocket `/realtime/v1/websocket`. Confirmar un solo `phx_join` del canal `realtime:gasope-public-fuel-prices` por ventana y su respuesta exitosa. Cambiar combustible y volver al seleccionado para verificar que sigue el mismo canal.
2. Mantener las ventanas abiertas y coordinar con el responsable para **observar la próxima actualización comercial legítima** de precio, stock o estado, sin generar una escritura de prueba. En ambas ventanas identificar el aviso `refresh` con cuerpo vacío, la consulta RPC posterior y la actualización visible. Si aún no ocurre una actualización legítima, el alta del canal queda comprobada y la entrega desde la base sigue pendiente.
3. Poner la ventana B sin red en DevTools. Confirmar el aviso de desconexión y los últimos datos. Restaurar la red y verificar que reconsulte y coincida con A sin recargar. Si se produce una actualización legítima mientras B está desconectada, usarla para comprobar la recuperación de un evento perdido.
4. Hacer cambios deliberados de precio, stock y aprobación o suspensión únicamente en una instancia aislada con datos sintéticos. En compartido, reservar esta comprobación para transiciones reales. Revertir una transacción de prueba en compartido no sirve para verificar el evento de un cambio confirmado.

### Verificación posterior a la aplicación en Supabase compartido

- El equipo aplicó el parche y reportó la misma huella de seguridad. Desde el entorno normal, Chrome recibió HTTP 200 de `/precios` y de la RPC compartida. Regular y GNV mostraron el estado vacío «No hay precios para esta búsqueda» y el indicador «En directo». El cliente público sin sesión obtuvo `SUBSCRIBED` en el canal real `gasope-public-fuel-prices`.
- El cierre con `next start` verificó en Chrome a 390 px un mosaico PNG real de `tile.openstreetmap.org` con HTTP 200 y atribución visible. Con coordenadas públicas simuladas por el navegador, el punto azul con borde blanco y etiqueta permanente «Tu ubicación» apareció incluso con el catálogo vacío. Con la bandera de demo habilitada en el proceso de producción, la pantalla siguió usando Supabase compartido y el mosaico esquemático devolvió HTTP 404. El escaneo del build no encontró los fixtures de demostración.
- Se comprobó la capacidad de publicación entre dos clientes con la clave pública. Un único mensaje WebSocket efímero en un tema temporal recibió acuse y llegó al segundo cliente. El ensayo no publicó `refresh` en el tema real ni ejecutó `realtime.send` ni modificó tablas. La recepción del aviso originado por un cambio comercial real queda pendiente de datos legítimos.
- Un Broadcast público no demuestra quién lo originó. Los avisos solo invalidan la consulta y sus datos se ignoran. El comparador agrupa avisos y admite una solicitud de reconsulta por Broadcast cada 10 segundos por pestaña. En Chrome, 16 avisos simulados produjeron dos lecturas separadas por esa ventana e ignoraron el contenido inyectado. La reconexión, la visibilidad y la revisión periódica conservan sus mecanismos de recuperación. El límite protege a cada pestaña de ráfagas, mientras que el cupo global del proveedor sigue siendo compartido. Si el volumen lo exige, coordinar una separación entre recepción y publicación, por ejemplo un canal privado con políticas de solo lectura y un mecanismo compatible con visitantes. Evitar cambiar la configuración global de Realtime sin revisar otras historias. [Autorización Realtime de Supabase](https://supabase.com/docs/guides/realtime/authorization)

### Pendientes del despliegue

| Pendiente | Estado y condición de verificación |
| --- | --- |
| Grifos y precios registrados | El equipo reportó consultas vacías en `gas_stations` y `fuel_prices`. La RPC compartida devolvió correctamente una lista vacía. Los establecimientos y precios reales aparecerán cuando haya grifos aprobados y precios registrados mediante los flujos correspondientes. |
| Evento real de Realtime | Se confirmó la suscripción al canal compartido y la entrega de un aviso efímero en un canal temporal. Falta observar en dos navegadores el aviso generado desde la base por una actualización legítima de precio, stock o estado. |
| OSRM de producción | La API pública y el trazado local se verificaron. Producción requiere `OSRM_BASE_URL` con un proveedor autorizado y comprobar una ruta con un grifo real aprobado. |

## Demostración exclusivamente local

Desde la raíz del repositorio, con las dependencias instaladas y Node 24, ejecutar:

```bash
node tests/demo-precios.mjs
```

Abrir `http://127.0.0.1:3100/precios`. La página muestra «Demostración local», nombres precedidos por `DEMO` y precios ficticios. El proceso abre un catálogo de solo lectura por loopback y una copia aislada de Next en su caché. Sobrescribe solo el entorno del proceso hijo y omite los archivos `.env`. No requiere un proyecto Supabase, una credencial compartida ni una base de datos local adicional.

1. En Regular, comparar **Menor precio** con **Más cercano**. El primero prioriza Quinua y el segundo Horizonte con el punto de ubicación de demostración.
2. Desmarcar «Solo combustible disponible», alternar los cinco distritos y probar GNV. El catálogo tiene seis establecimientos ficticios y cubre todos los combustibles.
3. Abrir Mapa, seleccionar un marcador y pulsar «Cómo llegar». La demo usa una cuadrícula esquemática local y las geometrías de seis rutas OSRM capturadas con coordenadas de ejemplo. El botón de ubicación usa una posición fija y la demo no necesita permiso de GPS. El entorno normal sigue usando la geolocalización del navegador. Los precios, las coordenadas simuladas y la reproducción de rutas permanecen en loopback durante la demo.
4. Detener el proceso con **Ctrl+C** en su terminal. Para volver al entorno normal, abrir la instancia habitual de Next o iniciar, si el puerto está libre, `npm run dev -- --hostname 127.0.0.1 --port 3102` y abrir `http://127.0.0.1:3102/precios`. El modo normal usa la configuración local habitual del repositorio. El modo demo exige desarrollo, una bandera del lanzador y una URL de API loopback. Sus fixtures viven en `tests/` y la aplicación de producción no los importa.

Chrome verificó el recorrido de demostración a 390 y 1440 px. Pasaron los filtros, el orden, los marcadores y la ruta, con tráfico de la aplicación exclusivamente por loopback. Las [rutas de muestra](../tests/fuel-prices-demo-routes.json) provienen de OSRM con datos de OpenStreetMap. Se reproducen localmente y no representan ubicaciones de gasolineras reales. [OSRM de FOSSGIS](https://routing.openstreetmap.de/about.html) · [Atribución de OpenStreetMap](https://www.openstreetmap.org/copyright)

### Dependencias entre historias

| Historia | Contrato de integración |
| --- | --- |
| HU-04 / GAS-12 | La ubicación opcional se maneja como `{ latitude, longitude }`. El selector es un filtro local de HU-05. La preferencia persistida y la búsqueda geográfica de HU-04 pueden integrarse después. |
| HU-06 / GAS-15 | `station_id` y el combustible seleccionado identifican el precio para vincular una confirmación. |
| HU-07 / GAS-16 | El precio y la unidad conservan la distinción entre galones y m³ para futuros cálculos. |
| HU-08 / GAS-17 | El panel escribe `fuel_prices.price`, `in_stock` y `updated_at`. Las escrituras generan la actualización de la consulta. |
| HU-12 / GAS-21 | La aprobación y la suspensión se reflejan mediante `gas_stations.status`. HU-05 consume ese estado y solo publica estaciones aprobadas con un precio para el combustible solicitado. |

## Validación y propuesta de entrega

- Pruebas unitarias y de regresión HU-03 con Node 24. `node --test tests/fuel-prices.test.mjs tests/subscriptions.test.mjs` ejecutó 41 pruebas con éxito.
- Prueba SQL desechable después del parche. `psql -X -v ON_ERROR_STOP=1 -f tests/fuel-prices-local.sql`. Terminó correctamente con el trigger de alta de perfiles del proyecto. Crea estaciones sintéticas dentro de una transacción y revierte sus cambios.
- Chrome con Playwright a 390 y 1440 px comprobó filtros, GPS denegado, estados vacíos y de error, marcadores y ruta. Dos contextos abiertos a la vez reflejaron un precio nuevo y una suspensión. Al reconectar, el segundo recuperó un cambio de stock cuyo aviso se había omitido. Se probaron rechazos HTTP por tamaño, origen cruzado, tipo de contenido, saturación y tiempo de espera. El HTTP usó PostgREST real. WebSocket, mosaicos y OSRM se simularon en ese recorrido. Una consulta independiente usó OSRM real.
- La regresión de navegación comprobó acceso público a login, registro y suscripciones, y redirección a login desde perfil y ambos paneles sin sesión. El flujo de Google OAuth queda fuera de esa prueba local.
- `npx tsc --noEmit`, `npm run lint`, `npm run build` y `git diff --check` finalizaron con código 0. El build conservó el aviso de deprecación de `middleware.ts`.

| Criterio de aceptación | Evidencia y alcance |
| --- | --- |
| 1. Listado, filtros y orden | Pruebas unitarias y recorrido en Chrome de combustible, distrito, stock, vacío, formato y orden por precio o cercanía. |
| 2. Solo grifos aprobados | Antes y después de dos aplicaciones, PostgreSQL 18.6 devolvió la misma huella de RLS, privilegios efectivos y triggers previos de las tablas auditadas. PostgREST 16.7 rechazó columnas privadas de la RPC y devolvió vacío al buscar cada estación pendiente, rechazada o suspendida como visitante, propietario y supervisor. El acceso directo a `owner_id` con el rol autenticado reprodujo el permiso previo. |
| 3. Actualización en vivo | PostgreSQL verificó un aviso sin filas y confirmó que un fallo simulado en `realtime.send` preserva el cambio de precio. Chrome recibió avisos simulados, consultó PostgREST real y recuperó un evento perdido después de reconectar. La entrega completa con Supabase Realtime del despliegue queda pendiente. |
| 4. Mapa interactivo | Chrome verificó la carga diferida de Leaflet, la selección de un marcador con precio y el dibujo de la ruta. |
| 5. Ruta, distancia y tiempo | El contrato OSRM pasó las pruebas unitarias. Una consulta al proveedor público con coordenadas públicas de Huamanga devolvió HTTP 200, geometría `LineString`, distancia y duración. La validación en producción requiere configurar el proveedor. |

La base local usó el esquema de las tablas y las políticas existentes, un esquema de autenticación mínimo y un sustituto de `realtime.send`. La columna geográfica PostGIS se omitió del entorno local, pues esta historia consume las coordenadas existentes. Los precios y las estaciones de prueba son sintéticos. El equipo aplicó el SQL compartido por separado y la verificación posterior se limitó a lecturas y al ensayo WebSocket descrito arriba.

**Commit** · `feat(GAS-13): implementar comparador de precios en vivo, mapa y rutas OSRM`

**PR propuesto** · `GAS-13 | Comparador de precios en vivo y rutas en Huamanga`

> Incorpora el comparador gratuito con filtros por combustible, distrito y stock, orden por precio o cercanía, mapa OpenStreetMap y rutas OSRM. La consulta pública devuelve precios de estaciones aprobadas y los avisos Realtime solicitan una nueva lectura. El parche ya está aplicado en Supabase compartido y la auditoría confirmó que se conserva la huella previa de seguridad. Quedan para despliegue la configuración del proveedor OSRM y la comprobación de un evento de base con precios de grifos reales.
