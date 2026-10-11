# Sistema Académico

Aplicación web para la gestión académica: kárdex, grupos, calificaciones, documentos, solicitudes, usuarios y roles, con auditoría de cambios y eventos de seguridad.

| Capa | Tecnología |
|------|------------|
| Frontend | React 18 + Vite + Tailwind (servido por nginx) |
| Backend | NestJS 10 (Node 20), JWT, RBAC por roles y permisos |
| Base de datos | PostgreSQL 16 |
| Despliegue | Docker Compose |

## Roles

`ESTUDIANTE`, `PROFESOR`, `JEFE_CARRERA` y `ADMIN`. Los permisos de cada rol se definen en `database/init/02_seed.sql` y se administran desde la pantalla *Roles y permisos*.

## Estructura

```
.
├── backend/            API NestJS (src/modules/*, src/filters, src/common)
├── frontend/           SPA React (src/pages, src/api, src/components)
├── database/init/      Scripts SQL (01_schema ... 06_cambios)
├── docker-compose.yml
└── .env.example
```

## Requisitos

- Docker y Docker Compose
- (Solo para desarrollo sin Docker) Node.js 20 y PostgreSQL 16

## Despliegue con Docker

1. Crea el archivo de entorno y edítalo:

   ```bash
   cp .env.example .env
   ```

   Cambia como mínimo `DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` y `ADMIN_PASSWORD`. Usa cadenas largas y aleatorias para los JWT, distintas entre sí. Configura también las variables `SMTP_*` y `FRONTEND_URL` si quieres que funcione la recuperación de contraseña por correo.

2. Construye y levanta los servicios:

   ```bash
   docker compose up -d --build
   ```

3. Crea el usuario administrador inicial (usa `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env`):

   ```bash
   docker compose exec backend npm run seed
   ```

4. Verifica que todo responde:

   ```bash
   curl http://localhost:3000/api/health      # {"status":"ok","db":"up",...}
   ```

| Servicio | URL |
|----------|-----|
| Frontend | http://localhost:8080 |
| API | http://localhost:3000/api |
| PostgreSQL (desde el host) | localhost:5433 |

## Base de datos y migraciones

Los scripts de `database/init/` se ejecutan en orden **solo la primera vez**, cuando el volumen `pgdata` está vacío. Si ya tienes una base de datos creada, aplica los scripts nuevos a mano. Por ejemplo, la migración `06_cambios.sql`:

```bash
docker exec -i academico_db psql -U <DB_USER> -d <DB_NAME> < database/init/06_cambios.sql
```

`06_cambios.sql` es idempotente (usa `IF NOT EXISTS` y recrea los triggers), así que puede ejecutarse más de una vez. Hazle un respaldo a la base antes de aplicarla en producción:

```bash
docker exec academico_db pg_dump -U <DB_USER> <DB_NAME> > respaldo.sql
```

Para empezar de cero (**borra todos los datos**): `docker compose down -v`.

## Variables de entorno

| Variable | Descripción |
|----------|-------------|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexión a PostgreSQL (con Docker, `DB_HOST` lo fija el compose) |
| `DATABASE_URL` | Opcional. Si se define, tiene prioridad sobre las variables `DB_*` |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES` | Token de acceso (por defecto 15m) |
| `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES` | Token de refresco (por defecto 7d) |
| `PORT` | Puerto del API (3000) |
| `NODE_ENV` | `production` o `development` |
| `UPLOADS_DIR` | Carpeta de archivos subidos (`/app/uploads`, volumen `uploads`) |
| `CORS_ORIGIN` | Orígenes permitidos, separados por comas |
| `TRUST_PROXY` | `false` sin proxy delante; `true`/`1` con un proxy (nginx); o el número de saltos. Si hay proxy y queda en `false`, la IP de auditoría será la del proxy |
| `VITE_API_URL` | URL del API que se incorpora al bundle del frontend al construirlo |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Administrador inicial (`npm run seed`) |
| `FRONTEND_URL` | URL pública del frontend, usada en los enlaces de los correos |
| `PASSWORD_RESET_EXPIRES_MINUTES` | Vigencia del enlace de recuperación (30) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Servidor de correo |

> Si cambias `VITE_API_URL`, reconstruye el frontend (`docker compose up -d --build frontend`) y actualiza `connect-src` en la cabecera CSP de `frontend/nginx.conf`.

## Desarrollo local (sin Docker)

```bash
# Base de datos: levanta solo PostgreSQL
docker compose up -d db

# Backend (http://localhost:3000/api). Con DB_HOST=localhost y DB_PORT=5433 en el .env
cd backend && npm install
npm run start:dev
npm run build && npm run seed      # administrador inicial

# Frontend (http://localhost:5173, con proxy de /api a localhost:3000)
cd frontend && npm install
npm run dev
```

## Logs y errores

- **Errores 500:** el cliente solo recibe `Error interno (ref xxxxxxxx)`. La causa real (código de PostgreSQL, mensaje y stack) queda en el log del backend con esa misma referencia:

  ```bash
  docker compose logs backend | grep xxxxxxxx
  ```

- **Esquema desactualizado:** si el API responde 503 con "La base de datos está desactualizada", falta aplicar una migración (ver arriba).
- **Auditoría de cambios** (`audit_logs`): triggers de PostgreSQL registran INSERT/UPDATE/DELETE en usuarios, estudiantes, profesores, grupos, inscripciones, calificaciones, documentos, solicitudes, materias y requerimientos. Nunca guardan `password_hash`, `refresh_token_hash` ni el contenido de archivos.
- **Eventos de seguridad** (`eventos_seguridad`): inicios de sesión correctos y fallidos, bloqueos, cambios de contraseña, etc., registrados con `AuditService.registrar()`.
- Ambos se consultan en la pantalla **Audit logs** (solo rol con permiso `audit:ver`), y por API en `GET /api/audit`, `/api/audit/eventos` y `/api/audit/catalogo`.

## Seguridad

- Contraseñas con bcrypt; JWT de acceso y refresco; rate limit global (100 peticiones por minuto).
- Cuerpo de las peticiones limitado a 100 kb; validación estricta de DTOs (`whitelist` y `forbidNonWhitelisted`).
- Helmet (CSP y HSTS) en el API, y CSP, HSTS y cabeceras de seguridad en nginx.
- HSTS solo surte efecto cuando el sitio se sirve por HTTPS: en producción coloca un terminador TLS delante.
- No subas el `.env` al repositorio (ya está en `.gitignore`).