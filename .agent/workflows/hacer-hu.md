---
description: Flujo estándar para implementar una Historia de Usuario (/hacer-hu HU-XX) en GASOPE Ayacucho.
---

# Workflow: Implementar Historia de Usuario (`/hacer-hu HU-XX`)

Ejecuta estos 6 pasos en orden estricto cada vez que se solicite implementar una historia de usuario (`HU-XX`):

## Paso 1: Leer contexto, Jira y esquema de base de datos
1. Lee `GEMINI.md` para recordar el stack obligatorio, roles RBAC y convenciones del proyecto.
2. Consulta `docs/HISTORIAS_USUARIO.md` buscando la `HU-XX` solicitada y extrae:
   - Código Jira (`GAS-XX`)
   - Épica y Sprint
   - Todos los criterios de aceptación
3. Consulta `supabase/schema.sql` para identificar exactamente las tablas, enums, columnas, índices, funciones y políticas RLS involucradas.

## Paso 2: Crear o cambiar a la rama de trabajo
1. Verifica el estado actual del repositorio con `git status`.
2. Crea o cambia a la rama correspondiente usando la convención obligatoria:
   ```bash
   git checkout -b feat/GAS-XX-slug
   ```
   *(Si la rama ya existe, cámbiate a ella con `git checkout feat/GAS-XX-slug`.)*

## Paso 3: Planificar archivos en `src/app/` y `src/lib/`
1. Define qué rutas, páginas y componentes se crearán o modificarán dentro de `src/app/`.
2. Verifica que los clientes de Supabase vivan en `src/lib/supabase/client.ts` y `src/lib/supabase/server.ts`, y la protección por rol en `src/middleware.ts`.
3. Diseña los esquemas de validación `zod` (moneda `S/ XX.XX`, combustibles `REGULAR`, `PREMIUM`, `DIESEL`, `GLP`, `GNV`, distritos de Huamanga, RUC de 11 dígitos, etc.).
4. Revisa `node_modules/next/dist/docs/` si necesitas confirmar convenciones de la versión instalada de Next.js.

## Paso 4: Implementar interfaz *mobile-first* conectada a Supabase
1. Desarrolla la interfaz *mobile-first* en español (Perú) usando Tailwind CSS y `lucide-react`.
2. Conecta las consultas y mutaciones a Supabase respetando las columnas exactas de `supabase/schema.sql` y las políticas RLS.
3. Valida todas las entradas del usuario y respuestas con `zod`.
4. Si la HU usa mapas (`react-leaflet` + OpenStreetMap + OSRM) o QR (`qrcode.react`), asegúrate de cargar los componentes dependientes del navegador solo en cliente.
5. Verifica que se cumplan todos los criterios de aceptación de la `HU-XX`.

## Paso 5: Validar tipos y compilación
1. Ejecuta el verificador de TypeScript estricto:
   ```bash
   npx tsc --noEmit
   ```
2. Corrige cualquier error de tipos, importación o sintaxis hasta obtener **cero errores**.
3. Si corresponde, ejecuta `npm run lint` o `npm run build` para confirmar la integridad del proyecto.

## Paso 6: Hacer commit con trazabilidad Jira
1. Revisa los archivos modificados con `git status` y `git diff`.
2. Realiza el commit incluyendo obligatoriamente el código `GAS-XX` en el mensaje:
   ```bash
   git add .
   git commit -m "feat(GAS-XX): <resumen breve de la HU-XX>"
   ```
