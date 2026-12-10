# GASOPE Ayacucho · Release 2

Rama de integración `feat/GAS-13-release-2`, creada desde `main` en `7331c1b`. El 10 de diciembre de 2026 se verificó que la referencia remota de `main` apunta al mismo commit. La aplicación se ejecuta localmente. La autorización para migrar el Supabase compartido está condicionada a verificar el proyecto, la compatibilidad, los permisos y el respaldo.

## Cierre de integración · 10 de diciembre de 2026

| Área | Estado comprobado |
| --- | --- |
| Supabase compartido | Proyecto `irrymydhhgqgryayqcka`. La auditoría interna y el respaldo parcial se obtuvieron mediante SQL Editor. La proyección pública de Sprint 1, el catálogo R2 y las consultas públicas de publicidad responden HTTP 200. |
| Migraciones | Las cuatro pasaron en un PostgreSQL/PostGIS aislado restaurado con los datos del respaldo. En Supabase compartido se aplicaron y verificaron la 001, la 002, la 003 y la 004. |
| Catálogo y precios | La proyección anónima devolvió 6 estaciones y 16 precios, todos positivos. Chrome abrió el comparador, la ficha de estación y el catálogo de planes en escritorio y móvil con el Supabase compartido. «Grifo Prueba Huamanga» tiene un nombre de prueba y comparte coordenadas con «Grifo Centro Huamanga». La proyección pública carece de evidencia documental suficiente para clasificar o corregir los dos registros. |
| Mapa, ubicación y ahorro | Chrome verificó escritorio y móvil, búsqueda, filtros, ubicación manual, recuperación del trazado y calculadora. El comparador consulta precios publicados en Supabase. Las API de ruta y distancias devolvieron resultados reales en desarrollo con dos puntos de Huamanga. |
| Sesión, permisos y fichas | Chrome verificó acceso anónimo, alta con correo, inicio de sesión en un contexto móvil nuevo, persistencia del perfil y acceso denegado a ambos paneles para un conductor. El usuario completó el inicio de sesión con Google y confirmó el retorno a Mi Perfil en localhost. |
| Fotografías y actualizaciones de precios | En Supabase compartido se guardaron precio y horario para la estación QA. Chrome recibió el aviso Realtime y completó la carga HTTP, la visualización y la retirada de la foto privada. |
| Confirmaciones, reportes y sello | En Supabase compartido pasaron el registro de confirmaciones y reportes, sus límites antispam, la resolución de un reporte y la concesión, suspensión y recuperación del sello. Se usó la estación de prueba en una transacción con `ROLLBACK`. |
| Publicidad geolocalizada | En Supabase compartido se verificaron la tarifa, el registro, la aprobación y la suspensión desde Chrome, con un anuncio QA fuera de la ventana pública. El filtrado geográfico y la publicación vigente pasaron con datos aislados. |
| Paneles y suscripciones | Se verificaron el catálogo de planes, el acceso a ambos paneles con roles QA y su denegación a un conductor. La activación, renovación y cancelación pasaron en el entorno aislado y en una transacción revertida en Supabase compartido. |
| GitHub | `origin/main` sigue en `7331c1b` y es antepasado de la rama. Se publicó `feat/GAS-13-release-2` y se abrió el PR hacia `main`. [Pull Request #5](https://github.com/pazzidx/gasope-ayacucho/pull/5). |
| Vercel | La integración de GitHub completó el Preview del commit `82378f8`. El dominio de Preview devuelve HTTP 302 a Vercel Authentication en todas las rutas probadas. Queda pendiente verificar la aplicación dentro del Preview con una sesión autorizada. El dominio público seguía devolviendo HTTP 200 en `/precios` y HTTP 404 en `/publicidad`. [Vercel Preview](https://gasope-ayacucho-git-feat-gas-13-release-2-pazzi3.vercel.app). |

Se corrigió la compatibilidad durante el cambio de versión. El cliente de Sprint 1 puede seguir guardando observaciones con sus seis campos originales. El trigger comprueba la cuenta, el estado de publicación, el precio confirmado y el mismo intervalo de espera que usa la operación R2. Las observaciones sin versión se conservan para revisión y no acreditan el sello. La prueba cubre el registro legado, el intervalo compartido entre ambos clientes y la protección del campo de versión.

**Auditoría desde el panel.** Si el equipo tiene acceso al SQL Editor, puede ejecutar [release-2-audit-dashboard.sql](../supabase/release-2-audit-dashboard.sql) y compartir el resultado completo de `seccion`, `objeto`, `detalle` y `total_filas`. El reporte compara metadatos y firmas de definiciones sin consultar filas de usuarios ni mostrar cuerpos de funciones. La auditoría del esquema y la verificación de un respaldo recuperable preceden las migraciones. La alternativa por terminal utiliza la variable local privada `SUPABASE_DB_URL`. [Conexión PostgreSQL de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Resultado de la auditoría compartida

El 10 de diciembre de 2026, antes de aplicar las migraciones, el SQL Editor devolvió las 228 filas del informe con el rol `postgres` y PostgreSQL 17.12. Las columnas, restricciones, índices, funciones y triggers públicos auditados coincidían con la referencia de Sprint 1. Las tablas públicas de la aplicación tenían RLS activo y eran propiedad de `postgres`. El proyecto conservaba las RPC y las publicaciones de Realtime auditadas. La política `price_confirmations_insert_antispam` difería en `WITH CHECK`. Storage usaba tablas administradas por `supabase_storage_admin`.

La [prevalidación desde SQL Editor](../supabase/release-2-preflight-dashboard.sql) confirmó 6 estaciones, 16 precios, 12 perfiles, 2 confirmaciones y 2 suscripciones. Había 0 ofertas flash y 0 anuncios, incluidos vigentes y programados. La regla remota aplica seis horas por usuario, estación y combustible y exige que la estación esté aprobada. La migración 001 conserva la ventana y ese alcance para el cliente de Sprint 1 y la RPC del Release 2. Las cuatro migraciones y sus pruebas de integración pasaron en una base local con la regla remota reproducida. El rol de SQL Editor tuvo los permisos necesarios para instalar las políticas de objetos de la 002 y crear el bucket privado.

El panel **Database → Backups** confirma plan Free, sin respaldo programado ni descarga. La alternativa para esta intervención es el respaldo lógico parcial descargado desde SQL Editor. [Respaldos de Supabase](https://supabase.com/docs/guides/platform/backups).

Se verificó la captura real del 10 de diciembre de 2026 a las 10:16:45, hora de Lima. Las dos firmas coincidieron. En un PostgreSQL 17 aislado se recuperaron exactamente las filas de las siete tablas. Se usaron identidades sintéticas con los IDs referenciados para comprobar las claves foráneas, ya que el CSV carece de usuarios de Auth. Sobre esa copia pasaron las cuatro migraciones, los verificadores y la reversión de funciones, permisos, políticas y triggers. La reversión conservó 6 estaciones, 16 precios, 12 perfiles, 2 confirmaciones, 2 suscripciones y las tablas de anuncios y ofertas vacías. Se conserva el respaldo original fuera de Git.

La 001 quedó confirmada en el SQL Editor del proyecto compartido y corroborada mediante REST anónimo. El catálogo devuelve 6 estaciones y 16 precios publicados, con el mismo reparto por combustible de Sprint 1. La comprobación confirmó RLS de confirmaciones, permisos de envío para autenticados y el trigger legado activo. El cliente carece de permiso para fijar la versión observada.

La 002 quedó confirmada en el SQL Editor. El bucket privado `gasope-media` admite JPEG, PNG y WebP de hasta 5 MiB y tiene las políticas `SELECT`, `INSERT` y `DELETE` previstas. La API pública devolvió S/ 2 por semana y cero anuncios publicados. La validación administrativa posterior comprobó las operaciones de Storage y la moderación del anuncio de prueba sin hacerlo visible.

La 003 quedó confirmada en el SQL Editor. Se mantienen las seis políticas de GAS-11 y RLS está activo. La función de administración se ejecuta con los permisos del invocador y el rol `anon` carece de permiso de ejecución. Se contabilizaron tres suscripciones frente a dos en el respaldo. La migración solo establece permisos y define la función. La consulta de conteo no identifica el origen de la diferencia.

La 004 quedó confirmada en el SQL Editor. RLS está activo. El rol autenticado puede ejecutar la función de envío, que exige el rol de conductor. Las comprobaciones negaron el envío anónimo, la inserción directa y la lectura de la identidad del autor. La API REST devolvió `401` con `42501` para lecturas anónimas de reportes y suscripciones. Al verificar la 004 se contaron 6 estaciones, 16 precios, 14 perfiles, 3 confirmaciones, 3 suscripciones, 0 ofertas flash y 0 anuncios, antes de las altas de prueba desde localhost.

Tras cada migración aprobada y aplicada, ejecutar únicamente su bloque de [release-2-verify-dashboard.sql](../supabase/release-2-verify-dashboard.sql) y comparar con los conteos previos.

### Validación administrativa controlada

Se prepararon tres identidades de QA en Supabase Auth, inicialmente con rol `CONDUCTOR`. Las contraseñas se cifraron con DPAPI para el usuario actual de Windows y se guardaron fuera del repositorio. Las dos cuentas de la prueba anterior conservan su rol de conductor. Sus contraseñas efímeras ya no están disponibles.

1. Ejecutar [el alta QA](../supabase/release-2-qa-setup.sql) en el SQL Editor del proyecto compartido. Asigna los dos permisos temporales y crea una estación `PENDIENTE` con UUID y nombre reservados. El resultado esperado es `visible: false`.
2. Ejecutar [la prueba de navegador administrativa](../tests/release-2-admin-browser.mjs) desde localhost con las credenciales cifradas inyectadas solo en el proceso. Cubre precios, Realtime, horarios, fotografías privadas, aislamiento y moderación de un anuncio con fecha futura. La estación permanece pendiente y el anuncio se suspende después de verificar su aprobación.
3. Ejecutar [la prueba SQL con reversión](../supabase/release-2-qa-transaction.sql) en SQL Editor. La aprobación de la estación, los reportes, las confirmaciones, el sello y las suscripciones de pago ocurren dentro de una transacción que termina en `ROLLBACK`. La prueba espera `estacion_visible_despues: false`.
4. Verificar el inicio de sesión con Google. Chrome inició el flujo con PKCE S256 y solicitó `/auth/callback` en `localhost:3000`, con `/perfil` como destino posterior. Supabase redirigió a Google. El usuario completó el flujo en su navegador y confirmó el retorno a Mi Perfil.
5. Tras la retirada de objetos por la API y el cierre de las pruebas, ejecutar [la limpieza QA](../supabase/release-2-qa-cleanup.sql) en SQL Editor. Revoca los dos roles temporales y borra solo las cuentas y los registros de esta prueba identificados expresamente. Si encuentra referencias fuera de alcance, detiene el borrado. El resultado esperado es `cuentas_restantes: 0` y `estacion_restante: false`.

El alta, la prueba transaccional y la limpieza pasaron en PostgreSQL/PostGIS aislado. El ensayo de limpieza conservó la estación de control y su precio.

En Supabase compartido, el SQL Editor confirmó los tres roles y `visible: false`. Chrome verificó el panel del administrador de grifo en escritorio y el de supervisión en móvil. Se guardó un precio de S/ 17,82 y el horario del lunes de 07:15 a 21:45. La lectura posterior confirmó el precio, su autor y su nueva marca de tiempo. El canal público de Realtime recibió `refresh` tras la escritura. El conductor no pudo consultar la fila privada, reportar la estación oculta ni firmar la URL de la imagen.

La foto sintética se cargó, abrió mediante URL firmada y retiró desde la interfaz. La API de Storage confirmó cero objetos en la carpeta de la estación de prueba. Un anuncio con inicio futuro pasó de pendiente a aprobado y suspendido. La API pública mantuvo el anuncio fuera de la lista y la lectura del propietario confirmó `SUSPENDIDO` e `is_active: false`. Ambos paneles de suscripciones se abrieron desde el navegador. Las firmas de la proyección pública coincidieron para 6 estaciones y 16 precios antes y después de las escrituras de navegador.

El SQL Editor de Supabase compartido completó el bloque transaccional. Pasaron las confirmaciones de dos conductores, el límite antispam de seis horas, el reporte y su resolución, la concesión, suspensión y recuperación del sello y la activación, renovación y cancelación del plan Básico. El resultado tras `ROLLBACK` fue `estacion_visible_despues: false`. Después de la prueba se confirmaron cero fotos de QA, el anuncio suspendido e inactivo y las mismas firmas del catálogo público de 6 estaciones y 16 precios.

La limpieza en Supabase confirmó `cuentas_restantes: 0` y `estacion_restante: false`. Se retiraron los roles administrativos temporales. La API de Auth rechazó las tres credenciales recientes de QA y el catálogo público devolvió una ficha nula para la estación eliminada. Las firmas de las 6 estaciones y los 16 precios públicos volvieron a coincidir con las capturadas al inicio de la verificación. Se retiró el archivo local de credenciales QA.

### Recuperación en el plan Free

- **Respaldo parcial del Release 2.** La [consulta de respaldo](../supabase/release-2-backup-dashboard.sql) devuelve una única fila con dos paquetes y sus firmas en una misma captura. Guarda los registros de las siete tablas públicas auditadas, las funciones reemplazadas, las columnas, restricciones, permisos, triggers y políticas pertinentes. El paquete de estructura está separado de los registros para generar la reversión sin incorporar datos personales.
- **Respaldo completo del proyecto.** Requiere una exportación autorizada de la base y la recuperación de los servicios asociados. El CSV parcial deja fuera los usuarios y credenciales de Auth, los objetos binarios de Storage, otras tablas y la configuración de la plataforma. [Respaldos de Supabase](https://supabase.com/docs/guides/platform/backups).
- **Acción en el panel.** Ejecutar únicamente la consulta de respaldo y descargar su resultado como CSV, sin editarlo, a una carpeta privada fuera del repositorio. El CSV contiene registros de la aplicación. Compartir solo su ruta en la máquina para que se verifiquen las firmas, los conteos y una restauración aislada. Mantener la copia fuera de Git y del chat.
- **Reversión de estructuras.** [El generador local](../supabase/release-2-recovery.py) produce un SQL ejecutable a partir del respaldo validado y de la [plantilla de reversión](../supabase/release-2-rollback-dashboard.sql). La reversión restablece las definiciones y el acceso de Sprint 1, retira los triggers y accesos incorporados por R2 y conserva las tablas, columnas, archivos y registros nuevos. Si hay anuncios con categorías que Sprint 1 no acepta, la reversión se detiene para conciliación. El esquema que resulta requiere una migración de reconciliación para reactivar R2.
- **Recuperación de registros.** La [plantilla de restauración](../supabase/release-2-restore-data.sql) inserta únicamente IDs faltantes. Si un ID ya existe con datos distintos, la operación se detiene sin sobrescribirlos. En el clon se necesita el esquema compatible y las identidades de Auth que actúan como claves foráneas. El paquete de datos se usa solo en una restauración controlada.

Los cuatro archivos de recuperación son herramientas de respaldo y reversión. Cualquier ejecución de recuperación en el proyecto compartido exige revisión y autorización específica.

El ensayo aislado de recuperación partió de registros sintéticos en las siete tablas. Se verificaron la restauración en un clon, el reintento sin duplicados, el rechazo de registros en conflicto y la reversión tras las cuatro migraciones. La comparación confirmó que se recuperaron las definiciones previas de funciones, permisos, políticas, restricciones y triggers y que se conservaron los registros introducidos después de R2.

## Backlog y plan

| Línea | Historias del repositorio | Entrega |
| --- | --- | --- |
| R2-01 · Acceso y sesión | GAS-9, GAS-10, GAS-13 | Explorador público, permisos de panel por perfil persistido y retorno local después del acceso. |
| R2-02 · Verificación de datos | GAS-21 | Informe SQL de solo lectura, referencias únicas, normalización de identidad comercial y revisión documentada. |
| R2-03 · Mapa | GAS-12, GAS-13 | GPS bajo demanda, selección manual, búsqueda, filtros, agrupación, trazado y enlaces a Google Maps. |
| R2-04 · Recomendación | GAS-16 | Costos, dos modos de compra, conversiones, duración y distancia de la red vial. |
| R2-05 · Experiencia de uso | GAS-13, GAS-17, GAS-21 | Navegación móvil de cuatro secciones, fichas sobre el mapa, paneles operativos y estados accesibles. |
| R2-06 · Fichas y reportes | GAS-15, GAS-17, GAS-18, GAS-21 | Horarios, precios, disponibilidad, fotos, servicios, pagos y datos de confianza con moderación. |
| R2-07 · Sello (HU-04 del informe) | GAS-19, GAS-15, GAS-21 | Criterios persistentes configurables, QR y suspensión o recuperación administrativa. |
| R2-08 · Anuncios (HU-05 del informe) | GAS-20 | Solicitud, fotos, revisión manual, tarifa semanal, vencimiento y filtros de publicidad. |
| Administración de planes | GAS-11, GAS-21 | Se conservan S/ 0, S/ 10, S/ 21 y S/ 39. El supervisor puede activar, renovar y cancelar con las reglas de elegibilidad de GAS-11. |

- [x] Auditoría del repositorio y del acceso REST público, confirmación de rama base y pruebas iniciales.
- [x] Implementación del catálogo, las rutas, la calculadora y los flujos de conductor.
- [x] Implementación de administración, anuncios, sello y migraciones.
- [x] Pruebas locales y registro de evidencias.
- [ ] Conexión con permisos, auditoría interna, respaldo recuperable, aplicación de las migraciones y validación con cuentas autorizadas en Supabase compartido.

## Migraciones en orden

1. [202612100001 · Estaciones, precios, perfiles y sello](../supabase/migrations/202612100001_release_2_stations.sql). Agrega datos públicos y revisión documentada, permisos mínimos, validación de identidad comercial, proyecciones públicas, sello derivado y confirmaciones de la versión exacta del precio. Cambia el acceso a tablas base mediante las políticas y proyecciones necesarias para propietarios, supervisores y visitantes. Conserva el contrato de `get_public_fuel_prices(fuel_type)` y sus notificaciones.
2. [202612100002 · Anuncios y fotos](../supabase/migrations/202612100002_release_2_ads_and_media.sql). Extiende `route_ads` con categorías, datos de contacto, revisión, fecha de vencimiento y tarifa. Crea el bucket privado `gasope-media` para fotos JPG, PNG y WebP de hasta 5 MB. Las rutas de Storage distinguen anuncios y estaciones. Los objetos autorizados se leen con URL firmada de cinco minutos. Los anuncios históricos quedan guardados para revisar su vigencia y aprobación antes de publicarlos.
3. [202612100003 · Administración de suscripciones](../supabase/migrations/202612100003_release_2_subscription_management.sql). Agrega un procedimiento de ejecución con permisos del usuario, RLS de GAS-11, bloqueo por cuenta para actualizar el alcance y vigencia de un mes calendario. Los importes y la lógica de solicitud siguen en el catálogo existente.
4. [202612100004 · Reportes de fichas](../supabase/migrations/202612100004_release_2_station_reports.sql). Agrega reportes identificados por categoría, un límite de seis horas por conductor y estación, acceso para el conductor y los administradores correspondientes, y resolución por el supervisor.

Las migraciones no incluyen borrados de filas ni inserciones de establecimientos, precios o fotos. Conservan la proyección del Sprint 1 para estaciones históricas aprobadas y marcan como pendientes de verificación documental las que no tienen fuente registrada. El supervisor puede activar el filtro estricto de publicación tras concluir la depuración. Los cambios de identidad o ubicación sobre una estación aprobada la devuelven a revisión. El RUC conserva la unicidad del Sprint 1 y la referencia oficial aporta una segunda clave; los candidatos por nombre y dirección normalizados requieren revisión antes de duplicarlos o corregirlos.

### Revisión previa, aplicación y reversión

1. Consultar el esquema con [release-2-audit.sql](../supabase/release-2-audit.sql) o con la versión de solo lectura para SQL Editor. La auditoría del proyecto compartido quedó documentada arriba. La proyección REST compartida mostró 16 precios públicos de 6 estaciones. Una coincidencia de coordenadas y un nombre con indicio de prueba quedaron para revisión documental. Con la clave pública, las tablas protegidas devolvieron HTTP 401 / `42501`.
2. Preparar una copia aislada con el esquema real y guardar un respaldo de la base, políticas, grants y metadatos de Storage antes de cualquier cambio compartido. Los scripts históricos GAS-11 y GAS-13 sirven para explicar divergencias. Sobre una base ya en uso se comparan antes de aplicar cualquier arreglo de compatibilidad. No volver a ejecutar `schema.sql` como mecanismo de actualización de una instalación existente.
3. Después de aprobar la revisión, aplicar cada archivo versionado por separado en el orden indicado. Cada migración tiene su propia transacción y un tiempo máximo breve de espera por bloqueos. Comprobar el resultado después de cada archivo y detener el siguiente ante un error. Registrar los archivos y versiones ejecutados.
4. Volver a ejecutar la auditoría y confirmar que los totales y precios base se conservan. Probar los tres roles y los accesos anónimos con las cuentas de prueba. Las correcciones documentales se previsualizan con [release-2-correction-template.sql](../supabase/release-2-correction-template.sql) y se registran en el panel. Conservar las filas originales, suspender los candidatos confirmados como pruebas o duplicados y revisar las referencias documentales antes de habilitar el filtro estricto.
5. Si un archivo falla dentro de su transacción, PostgreSQL revierte ese archivo. Ante un problema de publicación con migraciones confirmadas, el supervisor puede revertir el filtro estricto desde Configuración y suspender los anuncios o estaciones afectadas. Para revertir todo el esquema, restaurar el respaldo previo en un proyecto aislado, comparar el estado, exportar los datos creados después de la migración y acordar su reconciliación antes de cambiar el proyecto de la aplicación. Una reversión directa de DDL requiere reconciliar los datos nuevos.

### Reglas verificables

- **Sello.** Requiere estación aprobada con fuente y referencia oficial, al menos un combustible disponible, precios publicados actualizados en 72 horas, dos cuentas distintas que hayan confirmado una versión vigente en siete días y cero discrepancias de precio abiertas en esa ventana. La consola permite cambiar los umbrales. En modo automático se recupera al volver a satisfacerlos. Una suspensión explícita permanece hasta reevaluación. La tarifa y el plan de la estación no intervienen. El QR dirige a la ficha pública.
- **Confirmación.** Se registra precio, combustible, instante exacto del precio observado y usuario identificado. Un bloqueo por cuenta serializa la ventana de seis horas por estación y combustible. El máximo global es 20 observaciones de precio por hora. Las observaciones anteriores a una actualización conservan su historial y dejan de validar la nueva versión.
- **Reportes de ficha.** Se limitan a uno cada seis horas por estación y conductor y a diez por hora en toda la plataforma. El panel conserva la resolución de cada reporte.
- **Ahorro.** El asistente anónimo está debajo de **Buscar grifo** y se puede plegar en celulares. Recalcula con los filtros, los precios publicados con stock, la ubicación y la configuración de compra. Cambiar el importe, el vehículo o el precio reutiliza la tabla de OSRM cuando las coordenadas son las mismas. Las consultas de distancias usan una espera de 350 ms, cancelación y una caché local acotada que conserva las rutas válidas durante cinco minutos para próximas consultas. El mapa distingue menor precio, cercanía y conveniencia con marcadores separados de la publicidad.
- **Criterios del asistente.** El rendimiento es editable y el precio de referencia inicial es la mediana de los precios con stock. Las opciones avanzadas incluyen unidad de compra, alcance y recorrido. Para cantidad fija se minimiza abastecimiento más desplazamiento. Para presupuesto fijo se maximiza el combustible comprado con el saldo tras descontar el viaje. El viaje redondo usa las distancias y los tiempos independientes de ida y de vuelta. Se compara el ahorro contra la alternativa de menor precio unitario entre las demás opciones calculables. El asistente identifica esa alternativa y explica cuándo la recomendación consume menos combustible o requiere más tiempo.
- **Publicidad.** Tarifa inicial S/ 2.00 por semana, configurable. La tarifa queda vinculada a la solicitud. El supervisor documenta la revisión manual y aprueba, suspende o rechaza. La publicación queda dentro de la vigencia y el mapa puede limitar los resultados a hasta 1 500 m del origen o destino mediante PostGIS. Los anuncios tienen una marca propia y no se incluyen en las comparaciones de combustible.

## Entorno local

1. Instalar con `npm ci` y copiar [la plantilla de entorno](../.env.example) a `.env.local`. Usar la URL y la clave pública del Supabase aislado. No utilizar credenciales de administración en variables que empiecen por `NEXT_PUBLIC_`.
2. En una instalación de Supabase vacía, ejecutar primero [schema.sql](../supabase/schema.sql) y después las migraciones R2. Con Supabase CLI se puede iniciar un entorno local y conectar su instancia PostgreSQL para cargar el esquema base y las migraciones en ese orden. `supabase/migrations` contiene solo el incremento R2. [Guía de migraciones de Supabase](https://supabase.com/docs/guides/local-development/database-migrations).
3. En Auth del entorno de prueba, registrar la URL base y `http://127.0.0.1:3000/auth/callback` como retorno permitido. Si se abre la app como `http://localhost:3000`, agregar también su URL exacta. Para Google, configurar el proveedor y su URI en el proyecto de prueba. La aplicación acepta el retorno habitual por PKCE y los enlaces de correo con `token_hash` de tipo `email` o `signup` cuando se configura esa plantilla. [URLs de redirección de Supabase](https://supabase.com/docs/guides/auth/redirect-urls).
4. Configurar `OSRM_BASE_URL` para una instancia con cobertura de Perú y soporte de `route` y `table` con distancia y tiempo. Desarrollo tiene un proveedor limitado por defecto. Ejecutar `npm run dev -- --hostname 127.0.0.1 --port 3000`. Abrir `/precios` para el explorador, `/publicidad` para solicitudes y los paneles según el rol.

### Pruebas y evidencias

- `npm ci` instaló 375 paquetes desde el lockfile en un directorio temporal. Emitió avisos de dependencias pares de ESLint y terminó correctamente. Pasaron ESLint, TypeScript estricto sin salida incremental y la compilación de producción de Next.js. La aplicación de desarrollo quedó disponible en `http://127.0.0.1:3000`.
- Pasaron 50 pruebas unitarias y de regresión. La calculadora obtuvo S/ 76.79 para A y S/ 75.43 para B. Una consulta al proveedor OSRM real devolvió 675 m y 115 s de ida, y 881.4 m en la dirección de regreso.
- PostgreSQL 17 con PostGIS 3.7.0 validó el esquema del Sprint 1, las cuatro migraciones, RLS, antiabuso, escritura y moderación publicitaria, vigencia, recuperación del sello y operaciones de suscripción. Se ejecutaron también la auditoría y la plantilla de corrección. La prueba de integración usa una transacción que se revierte.
- Chrome validó navegación anónima, filtros, búsqueda, marcador, ficha móvil, trazado, caída y recuperación de red, presupuesto fijo, falta de retorno, GPS denegado, coordenadas manuales y redirección de rutas privadas. Capturas con datos de la demostración aislada. [Mapa en escritorio](release-2-evidence/mapa-escritorio.png) · [Ficha móvil](release-2-evidence/ficha-movil.png) · [Ahorro móvil](release-2-evidence/ahorro-movil.png).
- En la prueba inicial de Auth, Chrome verificó el alta por correo y el inicio de sesión desde otro contexto. El perfil modificado se leyó de nuevo tras ese inicio de sesión. Esa prueba creó `gasope-release2-qa-e31c44b6@example.com` y `gasope-release2-qa-f5e260d6@example.com` y editó el perfil de la segunda cuenta. Las operaciones posteriores con roles de QA se registran en la sección de validación administrativa.
- En desarrollo, `/api/precios/ruta` devolvió `200`, 884,6 m y una geometría de 10 puntos para una ruta de Huamanga. `/api/precios/distancias` devolvió `200` y una distancia utilizable para el mismo destino. Preview y Production requieren un `OSRM_BASE_URL` autorizado.
- La revisión de entrega volvió a ejecutar las 50 pruebas, ESLint, TypeScript, el build de producción y Chrome en escritorio y móvil. Gitleaks v8.30.1 no reportó secretos en el historial revisado. También se revisaron las rutas del índice y del historial y se compararon los valores sensibles de la configuración local sin imprimirlos. No aparecieron respaldos, credenciales locales ni coincidencias de valores sensibles en Git.
- La integración del asistente amplió la suite a 53 pruebas. La prueba de Chrome cubre ajustes de cantidad, presupuesto, vehículo, combustible y origen, reutilización de rutas, un cambio de precio simulado, recomendaciones, ausencia de stock o ruta y acceso anónimo desde un celular.

#### Cómo reproducir

- Unidad y regresiones con `node --test --test-isolation=none tests/*.test.mjs`.
- PostgreSQL/PostGIS aislado. En una base vacía de PostgreSQL independiente usar [el bootstrap de prueba](../tests/release-2-postgres-bootstrap.sql), cargar `schema.sql` y ejecutar `tests/fuel-prices-local.sql` para Sprint 1. Después aplicar las migraciones y ejecutar [release-2-integration.sql](../tests/release-2-integration.sql). El bootstrap reproduce las superficies mínimas de Auth, Storage y Realtime para ejecutar código y políticas reales de PostgreSQL. No reemplaza la prueba HTTP del servicio Supabase.
- Navegador con [release-2-browser.mjs](../tests/release-2-browser.mjs). Arrancar la app normal en el puerto 3000 y la [demostración aislada](../tests/demo-precios.mjs) en 3100. El segundo proceso es para pruebas y usa datos ficticios etiquetados. Instalar `playwright-core` en un directorio temporal y apuntar `PLAYWRIGHT_CORE_DIR` a ese paquete. Usar Chrome instalado o indicar `CHROME_BIN`. El directorio `RELEASE_2_EVIDENCE_DIR` es opcional para las capturas.

## Vercel

El repositorio ya está conectado a Vercel y GitHub registró el despliegue del Preview del PR. Con una sesión autorizada, comprobar en Preview la URL y clave pública de Supabase, `OSRM_BASE_URL` y la URL de retorno de Supabase Auth. Ejecutar el checklist con datos de prueba autorizados. Producción requiere una aprobación separada y variables de su propio entorno. [Entornos y variables](https://vercel.com/docs/environment-variables) · [Protección de despliegues](https://vercel.com/docs/deployment-protection).

## Checklist con usuarios

- [ ] Abrir el explorador sin cuenta. Probar búsqueda, combustibles, distrito, stock, precio y distancia. Seleccionar estaciones con coordenadas compartidas.
- [ ] Conceder y denegar GPS. Elegir origen manual. Verificar trazado, tiempo vial, Google Maps y recuperación tras errores de red.
- [ ] Comparar ambos modos, litros y galones, ida y vuelta y el ejemplo A/B. Comprobar resultados ausentes cuando no hay ruta.
- [ ] Registrar conductor por correo, verificar el enlace, iniciar sesión, editar nombre y distrito, recuperar el destino y cerrar sesión. Repetir el acceso con Google configurado.
- [ ] Probar el panel de un propietario y el acceso denegado a los datos de otro. Confirmar propagación de precios y disponibilidad.
- [ ] Revisar foto legítima y rechazo de formatos no admitidos, acceso a foto antes y después de la aprobación, horario nocturno y métodos de pago.
- [ ] Confirmar precio, reportar discrepancia, probar el intervalo de seis horas y la resolución administrativa. Probar también un reporte de información de la ficha.
- [ ] Verificar otorgamiento, caducidad, suspensión y restauración del sello. Escanear el QR desde otro dispositivo en un entorno accesible por ambos.
- [ ] Registrar un anuncio, cargar foto, aprobar manualmente, buscar por ubicación y comprobar que vence y no altera el orden económico.
- [ ] Verificar altas, cambios de rol y suscripciones de S/ 0, 10, 21 y 39 con cuentas aisladas. Recorrer el mapa, fichas y paneles en celular, tablet y escritorio.

## Archivos y commits

- `644815e` · Autenticación, perfil y protección de rutas.
- `df47b1d` · Migraciones, permisos y pruebas de base de datos.
- `938399e` · Mapa público, fichas, rutas y cálculo de conveniencia.
- `886c3d3` · Operación de grifos, solicitudes de anuncios y administración.
- Consultar `git log --oneline 7331c1b..HEAD` para los commits de cierre y `git diff --name-status 7331c1b..HEAD` para el inventario de Git.

<details>
<summary>Inventario de archivos de la entrega</summary>

```text
M  .gitignore
M  README.md
A  .env.example
A  docs/RELEASE_2.md
A  docs/RELEASE_2_PR.md
A  docs/release-2-evidence/ahorro-movil.png
A  docs/release-2-evidence/ficha-movil.png
A  docs/release-2-evidence/mapa-escritorio.png
A  src/app/admin-grifo/gestion/actions.ts
A  src/app/admin-grifo/gestion/page.tsx
M  src/app/admin-grifo/page.tsx
A  src/app/api/precios/distancias/route.ts
M  src/app/api/precios/ruta/route.ts
M  src/app/auth/callback/route.ts
M  src/app/globals.css
M  src/app/page.tsx
M  src/app/perfil/actions.ts
M  src/app/precios/FuelPriceComparator.tsx
M  src/app/precios/FuelPriceMap.tsx
A  src/app/precios/SavingsPanel.tsx
A  src/app/precios/SponsoredDetail.tsx
A  src/app/precios/StationDetail.tsx
A  src/app/precios/StationReport.tsx
M  src/app/precios/page.tsx
A  src/app/publicidad/AdForm.tsx
A  src/app/publicidad/actions.ts
A  src/app/publicidad/page.tsx
M  src/app/super-admin/aprobacion-grifos/page.tsx
M  src/app/super-admin/auditoria/page.tsx
M  src/app/super-admin/publicidad/page.tsx
A  src/app/super-admin/release-2/actions.ts
A  src/app/super-admin/release-2/page.tsx
M  src/components/auth/LoginForm.tsx
M  src/components/auth/RegisterForm.tsx
A  src/components/stations/PhotoManager.tsx
A  src/components/stations/ReleaseForm.tsx
A  src/components/stations/StationQr.tsx
M  src/lib/auth/client-profile.ts
M  src/lib/auth/roles.ts
M  src/lib/auth/session.ts
M  src/lib/fuel-prices/routes.ts
A  src/lib/release-2/forms.ts
A  src/lib/release-2/public-data.ts
A  src/lib/release-2/savings.ts
A  src/lib/release-2/use-public-catalog.ts
A  src/lib/release-2/use-road-table.ts
M  src/lib/supabase/server.ts
M  src/lib/super-admin/navigation.ts
R087  src/middleware.ts  src/proxy.ts
M  src/types/database.ts
A  supabase/migrations/202612100001_release_2_stations.sql
A  supabase/migrations/202612100002_release_2_ads_and_media.sql
A  supabase/migrations/202612100003_release_2_subscription_management.sql
A  supabase/migrations/202612100004_release_2_station_reports.sql
A  supabase/release-2-audit.sql
A  supabase/release-2-correction-template.sql
M  supabase/schema.sql
M  tests/demo-precios.mjs
A  tests/release-2-auth.test.mjs
A  tests/release-2-browser.mjs
A  tests/release-2-integration.sql
A  tests/release-2-postgres-bootstrap.sql
A  tests/release-2-savings.test.mjs
```

</details>
