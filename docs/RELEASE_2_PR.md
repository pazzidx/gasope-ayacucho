# Borrador de Pull Request · GASOPE Ayacucho Release 2

**Base** `main` · **Rama** `feat/GAS-13-release-2`

## Resumen

- Incorpora el explorador público con mapa, rutas OSRM, fichas y comparación del costo de abastecimiento y desplazamiento.
- Agrega verificación documental, sello, fotografías, publicidad geolocalizada, reportes y administración de suscripciones.
- Preserva la proyección de precios y el registro de observaciones del cliente Sprint 1 durante la transición.

## Verificación

- [x] 50 pruebas unitarias y de regresión, lint, TypeScript y compilación de producción.
- [x] Navegación y recorridos de Chrome en escritorio y móvil.
- [x] Respaldo y restauración locales, regresión de Sprint 1 y aplicación de las cuatro migraciones en PostgreSQL/PostGIS aislado.
- [ ] Auditoría autenticada y respaldo recuperable del Supabase compartido.
- [ ] Migraciones y confirmación de persistencia mediante Auth, Storage y cuentas de prueba en Supabase compartido.
- [ ] Confirmación de las variables y recorridos en Vercel Preview.

Consultar el [documento de entrega](RELEASE_2.md) para el orden de las migraciones, la estrategia de reversión y las evidencias. La publicación de la rama, el PR y la promoción a producción se realizan tras la validación correspondiente.
