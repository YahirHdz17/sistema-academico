-- Usuarios de prueba para desarrollo (se ejecuta solo al crear la BD desde cero)
-- Contraseñas: se comparten por chat privado, aquí solo van los hashes bcrypt.

-- Usuarios (sin tokens de sesión ni último login)
INSERT INTO public.usuarios
  (id, email, password_hash, nombre, apellido_paterno, apellido_materno, telefono,
   activo, refresh_token_hash, ultimo_login, intentos_fallidos, bloqueado_hasta, debe_cambiar_password)
VALUES
  ('739262ff-0dda-492a-85b5-d1e67f9f7943', 'coronajoseluis201@gmail.com',
   '$2a$12$bfEWCjDzAvsh7eHxKTUxuuD0Afdx41KEye4p7Wl4op0VlPAFppxfO',
   'Jose Luis', 'Corona', 'Juan', '7268954123', true, NULL, NULL, 0, NULL, false),
  ('90d1f31e-259b-4f13-8ce1-486aee4e8c8e', 'tareasdeadriuaemex@gmail.com',
   '$2a$12$LN4U.I3njdrNCGv0WRxSGuUb6U3vODfZvkA3vaLcKnEwNoX40ChPm',
   'Adriana', 'Quiroz', 'Flores', '7568952156', true, NULL, NULL, 0, NULL, false),
  ('b312e66b-3b60-4245-bb73-a804ab85479a', 'serch1144l@gmail.com',
   '$2a$12$JmyubypA0qhCSV2y/WlVS.ZG1qebbWxy2oTpdGBDlTS9bOUWGy1Ki',
   'Sergio', 'Guerrero', 'Hernandez', '7224171549', true, NULL, NULL, 0, NULL, false)
ON CONFLICT DO NOTHING;

-- Roles (por código, para no depender de los ids)
INSERT INTO public.roles_usuarios (usuario_id, rol_id)
SELECT 'b312e66b-3b60-4245-bb73-a804ab85479a', id FROM public.roles WHERE codigo = 'ESTUDIANTE'
ON CONFLICT DO NOTHING;
INSERT INTO public.roles_usuarios (usuario_id, rol_id)
SELECT '739262ff-0dda-492a-85b5-d1e67f9f7943', id FROM public.roles WHERE codigo = 'PROFESOR'
ON CONFLICT DO NOTHING;
INSERT INTO public.roles_usuarios (usuario_id, rol_id)
SELECT '90d1f31e-259b-4f13-8ce1-486aee4e8c8e', id FROM public.roles WHERE codigo = 'JEFE_CARRERA'
ON CONFLICT DO NOTHING;

-- Perfiles
INSERT INTO public.estudiantes
  (id, usuario_id, matricula, carrera, semestre, estatus, fecha_ingreso)
OVERRIDING SYSTEM VALUE
VALUES
  (11, 'b312e66b-3b60-4245-bb73-a804ab85479a', '1010',
   '(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones', 1, 'ACTIVO', '2026-10-18')
ON CONFLICT DO NOTHING;

INSERT INTO public.jefes_carrera (id, usuario_id, carrera)
OVERRIDING SYSTEM VALUE
VALUES
  (1, '90d1f31e-259b-4f13-8ce1-486aee4e8c8e',
   '(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones')
ON CONFLICT DO NOTHING;

INSERT INTO public.profesores
  (id, usuario_id, numero_empleado, departamento, especialidad, activo, fecha_alta)
OVERRIDING SYSTEM VALUE
VALUES
  (1, '739262ff-0dda-492a-85b5-d1e67f9f7943', '1000', 'Sistemas y Computación', 'Programación', true, '2026-10-18')
ON CONFLICT DO NOTHING;

-- Que las secuencias sigan después de los ids insertados a mano
SELECT pg_catalog.setval('public.estudiantes_id_seq', 11, true);
SELECT pg_catalog.setval('public.jefes_carrera_id_seq', 1, true);
SELECT pg_catalog.setval('public.profesores_id_seq', 1, true);