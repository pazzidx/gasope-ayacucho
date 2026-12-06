# GEMINI.md — Contexto y Reglas de Arquitectura (GASOPE Ayacucho)

## 1. Descripción del Proyecto
**GASOPE Ayacucho** es una plataforma web *mobile-first* para consultar, comparar y reportar precios de combustible en tiempo real en los **5 distritos metropolitanos de la provincia de Huamanga (Ayacucho, Perú)**:
1. **Ayacucho**
2. **Carmen Alto**
3. **San Juan Bautista**
4. **Jesús Nazareno**
5. **Andrés Avelino Cáceres Dorregaray**

---

## 2. Stack Tecnológico Obligatorio
- **Framework**: Next.js (App Router) con carpeta raíz de código en `src/`. *(Nota: verificar las guías de la versión instalada en `node_modules/next/dist/docs/` antes de usar APIs nuevas o cambiadas).*
- **Lenguaje**: TypeScript estricto (`"strict": true` en `tsconfig.json`).
- **Estilos e Iconografía**: Tailwind CSS + Lucide React (`lucide-react`).
- **Backend y Base de Datos**: Supabase (PostgreSQL + extensión PostGIS + Auth + Realtime) mediante `@supabase/supabase-js` y `@supabase/ssr`.
- **Mapas y Ruteo**: `react-leaflet` + `leaflet` + OpenStreetMap + OSRM *(cargar componentes de mapa únicamente en cliente con `dynamic(..., { ssr: false })`)*.
- **Validación**: `zod` para validación de formularios, parámetros, payloads de API/Server Actions y variables de entorno.
- **Códigos QR**: `qrcode.react` para generación de QR físicos del Sello Grifo Transparente.
- **Despliegue**: Vercel.

---

## 3. Roles RBAC (`user_role`)
Todo acceso y flujo de la aplicación se rige estrictamente por estos 3 roles definidos en `public.profiles.role`:
- `CONDUCTOR`: Consulta precios en vivo, filtra por distrito o GPS, traza rutas OSRM, usa la calculadora de ahorro y confirma precios en grifo.
- `ADMIN_GRIFO`: Administra su(s) estación(es) de servicio, actualiza precios y stock en tiempo real, gestiona servicios, publica ofertas flash y descarga su QR de transparencia.
- `SUPER_ADMIN`: Aprueba o rechaza registros de grifos por RUC, audita la plataforma, administra planes de suscripción y gestiona la publicidad geolocalizada en ruta.

---

## 4. Reglas Obligatorias Antes de Programar Cualquier HU
Antes de escribir código para cualquier Historia de Usuario (`HU-XX`), debes cumplir sin excepción:
1. **Consultar `docs/HISTORIAS_USUARIO.md`**: Obtener el código Jira exacto (`GAS-XX`), la épica, los puntos y todos los criterios de aceptación de la HU.
2. **Consultar `supabase/schema.sql`**: Respetar exactamente los nombres de tablas, enums, columnas, restricciones, triggers y políticas RLS. No inventar columnas ni modificar el esquema sin actualizar `supabase/schema.sql`.
3. **Gestionar la rama Git**: Crear o cambiar a la rama `feat/GAS-XX-nombre-corto` antes de iniciar los cambios (ejemplo: `feat/GAS-13-comparador-precios`).
4. **Trazabilidad en commits**: Incluir el código `GAS-XX` en **todo** mensaje de commit (ejemplo: `feat(GAS-13): implementar comparador de precios en vivo`).
5. **Validación previa al cierre**: Ejecutar `npx tsc --noEmit` (y verificar que no existan errores de compilación ni tipado) antes de dar por terminada la HU.

---

## 5. Convenciones de Código y Dominio
- **Clientes Supabase**:
  - Cliente navegador (Client Components): `src/lib/supabase/client.ts`
  - Cliente servidor (Server Components, Server Actions y Route Handlers): `src/lib/supabase/server.ts`
- **Protección por rol y sesión**:
  - Control de acceso y protección de rutas por rol en `src/middleware.ts`.
- **Moneda**:
  - Soles peruanos expresados visualmente como `S/ XX.XX` (ej. `S/ 16.50`).
  - Almacenamiento en base de datos como `NUMERIC(6,2)`.
- **Tipos de combustible (`fuel_type`)**:
  - Valores exactos permitidos: `REGULAR`, `PREMIUM`, `DIESEL`, `GLP`, `GNV`.
- **Idioma e Interfaz**:
  - Interfaz 100% en español (Perú), diseño *mobile-first*, legible en pantalla móvil bajo uso rápido en ruta.
- **Validación**:
  - Validar toda entrada de usuario con esquemas `zod` antes de enviar mutaciones a Supabase.
