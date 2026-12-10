# Borrador de Pull Request · GASOPE Ayacucho Release 2

**Base** `main` · **Rama** `feat/GAS-13-release-2`

## Resumen

- Incorpora el explorador público con mapa, rutas OSRM, fichas y comparación del costo de abastecimiento y desplazamiento.
- Agrega verificación documental, sello, fotografías, publicidad geolocalizada, reportes y administración de suscripciones.
- Preserva la proyección de precios y el registro de observaciones del cliente Sprint 1 durante la transición.
- Integra el asistente anónimo debajo del buscador y recalcula automáticamente con precios de Supabase y rutas de OSRM. Reutiliza y cancela consultas de rutas, distingue los grifos destacados en el mapa y explica qué alternativa se usa para estimar el ahorro.

## Verificación

- [x] 53 pruebas unitarias y de regresión, lint, TypeScript y compilación de producción.
- [x] Navegación y recorridos de Chrome en escritorio y móvil.
- [x] Respaldo y restauración locales, regresión de Sprint 1 y aplicación de las cuatro migraciones en PostgreSQL/PostGIS aislado.
- [x] Auditoría y respaldo lógico parcial de Supabase compartido, con ensayo de restauración y reversión aislado.
- [x] Migraciones 001 a 004 verificadas en Supabase compartido. Chrome confirmó el alta por correo y la persistencia de un cambio de perfil en una sesión nueva.
- [x] Ensayo aislado de alta administrativa temporal, pruebas transaccionales y limpieza de registros de QA con un control comercial preservado.
- [x] Carga y retirada HTTP en Storage, entrega Realtime, actualizaciones de precio y horario, y registro y moderación de publicidad desde ambos paneles QA. La proyección pública conservó las mismas firmas.
- [x] Ensayo transaccional de confirmaciones, antispam, reportes, sello y suscripciones de pago en Supabase compartido. La estación de QA permaneció oculta tras la reversión.
- [x] Limpieza de QA en Supabase compartido, sin cambios en las firmas del catálogo público.
- [x] Inicio de sesión con Google y retorno a Mi Perfil en localhost, confirmados por el usuario.
- [x] Revisión final de `main`, compilación, pruebas de navegador y escaneo del historial de Git en busca de credenciales y archivos privados.
- [x] Vercel creó el Preview protegido asociado al PR. [Vercel Preview](https://gasope-ayacucho-git-feat-gas-13-release-2-pazzi3.vercel.app).
- [ ] Confirmación de las variables y prueba funcional dentro del Preview, pendiente de una sesión autorizada en Vercel.

Consultar el [documento de entrega](RELEASE_2.md) para el orden de las migraciones, la estrategia de reversión y las evidencias. La promoción a producción requiere autorización final.
