-- =====================================================================
-- SEED: ROLES, PERMISOS Y ASIGNACIONES
-- =====================================================================

BEGIN;

INSERT INTO roles (codigo, nombre, descripcion) VALUES
  ('ESTUDIANTE',   'Estudiante',       'Consulta su kárdex, sube documentos y crea solicitudes'),
  ('PROFESOR',     'Profesor',         'Gestiona calificaciones y alumnos de sus grupos asignados'),
  ('JEFE_CARRERA', 'Jefe de Carrera',  'Administra profesores, grupos y asignación de alumnos'),
  ('ADMIN',        'Administrador',    'Control total del sistema, usuarios, roles y auditoría')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  -- Calificaciones
  ('calificaciones:ver_propias',   'calificaciones', 'Ver sus propias calificaciones'),
  ('calificaciones:ver_grupo',     'calificaciones', 'Ver calificaciones de sus grupos'),
  ('calificaciones:ver_todas',     'calificaciones', 'Ver calificaciones de cualquier grupo'),
  ('calificaciones:registrar',     'calificaciones', 'Registrar calificaciones en grupos asignados'),
  ('calificaciones:editar',        'calificaciones', 'Editar calificaciones en grupos asignados'),
  ('calificaciones:editar_todas',  'calificaciones', 'Editar calificaciones de cualquier grupo'),
  -- Documentos
  ('documentos:subir',             'documentos', 'Subir documentos propios'),
  ('documentos:ver_propios',       'documentos', 'Ver documentos propios'),
  ('documentos:revisar',           'documentos', 'Aprobar o rechazar documentos'),
  -- Solicitudes
  ('solicitudes:crear',            'solicitudes', 'Crear solicitudes'),
  ('solicitudes:ver_propias',      'solicitudes', 'Ver solicitudes propias'),
  ('solicitudes:gestionar',        'solicitudes', 'Resolver solicitudes de estudiantes'),
  -- Grupos
  ('grupos:ver_asignados',         'grupos', 'Ver grupos asignados'),
  ('grupos:gestionar',             'grupos', 'Crear, editar y asignar profesor a grupos'),
  ('grupos:asignar_alumnos',       'grupos', 'Asignar alumnos a grupos'),
  -- Profesores
  ('profesores:gestionar',         'profesores', 'Alta y baja de profesores'),
  -- Usuarios y roles
  ('usuarios:gestionar',           'usuarios', 'CRUD de usuarios'),
  ('roles:asignar',                'roles', 'Asignar roles y permisos'),
  -- Administración
  ('operaciones:condicionadas',    'administracion', 'Ejecutar operaciones condicionadas'),
  ('audit:ver',                    'auditoria', 'Consultar audit logs')
ON CONFLICT (codigo) DO NOTHING;

-- Asignación de permisos por rol
INSERT INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM (VALUES
  -- ESTUDIANTE
  ('ESTUDIANTE', 'calificaciones:ver_propias'),
  ('ESTUDIANTE', 'documentos:subir'),
  ('ESTUDIANTE', 'documentos:ver_propios'),
  ('ESTUDIANTE', 'solicitudes:crear'),
  ('ESTUDIANTE', 'solicitudes:ver_propias'),
  -- PROFESOR
  ('PROFESOR', 'grupos:ver_asignados'),
  ('PROFESOR', 'calificaciones:ver_grupo'),
  ('PROFESOR', 'calificaciones:registrar'),
  ('PROFESOR', 'calificaciones:editar'),
  -- JEFE_CARRERA
  ('JEFE_CARRERA', 'grupos:ver_asignados'),
  ('JEFE_CARRERA', 'grupos:gestionar'),
  ('JEFE_CARRERA', 'grupos:asignar_alumnos'),
  ('JEFE_CARRERA', 'profesores:gestionar'),
  ('JEFE_CARRERA', 'calificaciones:ver_todas'),
  ('JEFE_CARRERA', 'documentos:revisar'),
  ('JEFE_CARRERA', 'solicitudes:gestionar'),
  -- ADMIN
  ('ADMIN', 'usuarios:gestionar'),
  ('ADMIN', 'roles:asignar'),
  ('ADMIN', 'operaciones:condicionadas'),
  ('ADMIN', 'audit:ver'),
  ('ADMIN', 'calificaciones:ver_todas'),
  ('ADMIN', 'calificaciones:editar_todas'),
  ('ADMIN', 'grupos:gestionar'),
  ('ADMIN', 'grupos:asignar_alumnos'),
  ('ADMIN', 'profesores:gestionar'),
  ('ADMIN', 'documentos:revisar'),
  ('ADMIN', 'solicitudes:gestionar')
) AS m(rol, permiso)
JOIN roles    r ON r.codigo = m.rol
JOIN permisos p ON p.codigo = m.permiso
ON CONFLICT DO NOTHING;

COMMIT;