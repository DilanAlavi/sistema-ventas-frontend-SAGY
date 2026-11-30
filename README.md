# SAGY · Frontend

Interfaz web del **Sistema de Ventas e Inventarios**.

- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS 4** + **shadcn/ui** (componentes en `src/components/ui`)
- **TanStack Query** (llamadas a la API), **React Hook Form** + **Zod** (formularios)
- **React Router** (rutas por rol)
- Despliegue en **Vercel**

## Configuración local

```bash
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:3000/api
npm run dev              # http://localhost:5173
```

El backend debe estar corriendo (ver el repo `sistema-ventas-backend-SAGY`).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Verifica tipos y genera `dist/` |
| `npm run preview` | Sirve el build localmente |
| `npm run lint` | ESLint |

## Estructura

```
src/
  auth/                 Contexto de sesión y protección de rutas
  components/
    layout/             Menú lateral, barra superior y configuración del menú (nav-config.ts)
    feedback/           Popup de éxito ("Listo") y diálogo de confirmación
    ui/                 Componentes de shadcn/ui
    common.tsx          Encabezados, campos de formulario, paginación, etiquetas
  hooks/                Hooks reutilizables
  lib/                  Cliente de API, formatos (fechas, roles), permisos
  pages/                Pantallas (login, inicio, usuarios, sedes, auditoría…)
  types/                Tipos compartidos
  router.tsx            Rutas de la app
```

## Agregar un módulo nuevo

1. Crea la página en `src/pages/<modulo>/`.
2. Agrega la ruta en `src/router.tsx` (protegida con `RequireRole` si hace falta).
3. Agrega la entrada al menú en `src/components/layout/nav-config.ts` con sus `roles`.

Para agregar componentes de shadcn: `npx shadcn@3 add <componente>`.

## Despliegue en Vercel

1. **Add New → Project** e importa este repositorio (Vercel detecta Vite solo).
2. **Environment Variables:** `VITE_API_URL=https://<tu-backend>.onrender.com/api`
3. Deploy. `vercel.json` ya redirige todas las rutas a `index.html`.
4. Copia la URL de Vercel en la variable `FRONTEND_URL` del backend en Render.
