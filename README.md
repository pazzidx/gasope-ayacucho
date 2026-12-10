# GASOPE Ayacucho

Plataforma web *mobile-first* de precios de combustible en tiempo real para los **5 distritos metropolitanos de Huamanga**:
- Ayacucho
- Carmen Alto
- San Juan Bautista
- Jesús Nazareno
- Andrés Avelino Cáceres Dorregaray

---

## Guía rápida para el equipo

### 1. Clonar el repositorio
```bash
git clone <URL_DEL_REPOSITORIO>
cd gasope-ayacucho
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
Duplica el archivo `.env.example` como `.env.local` y completa tus credenciales de Supabase:
```bash
cp .env.example .env.local
```
En PowerShell (Windows):
```powershell
Copy-Item .env.example .env.local
```
Variables requeridas en `.env.local`:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 4. Preparar la base de datos en Supabase
1. Abre tu proyecto en Supabase y dirígete al **SQL Editor**.
2. Ejecuta el contenido completo de [`supabase/schema.sql`](supabase/schema.sql) para habilitar PostGIS, crear los enums, tablas, triggers y políticas RLS.

### 5. Ejecutar en desarrollo local
```bash
npm run dev
```

### 6. Desarrollar Historias de Usuario en Antigravity
1. Abre el repositorio en **Antigravity**.
2. Consulta el contexto en [`GEMINI.md`](GEMINI.md) y el backlog en [`docs/HISTORIAS_USUARIO.md`](docs/HISTORIAS_USUARIO.md).
3. Ejecuta el flujo automatizado para implementar la historia deseada:
   ```text
   /hacer-hu HU-XX
   ```
   Por ejemplo: `/hacer-hu HU-01` o `/hacer-hu HU-05`.

---

## Estructura de referencia
- [`GEMINI.md`](GEMINI.md): Stack obligatorio, roles RBAC (`CONDUCTOR`, `ADMIN_GRIFO`, `SUPER_ADMIN`) y reglas de desarrollo.
- [`.agent/workflows/hacer-hu.md`](.agent/workflows/hacer-hu.md): Workflow `/hacer-hu HU-XX`.
- [`docs/HISTORIAS_USUARIO.md`](docs/HISTORIAS_USUARIO.md): Las 12 Historias de Usuario divididas en 3 Sprints con códigos Jira (`GAS-XX`).
- [`supabase/schema.sql`](supabase/schema.sql): Esquema PostgreSQL + PostGIS + Triggers + RLS.
- [`.env.example`](.env.example): Plantilla de variables de entorno.
- [`docs/RELEASE_2.md`](docs/RELEASE_2.md): Migraciones, verificación de datos, flujos de usuario y guía de pruebas del Release 2.
