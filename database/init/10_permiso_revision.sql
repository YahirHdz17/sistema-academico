INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  ('solicitudes:revisar', 'solicitudes', 'Atender revisiones de calificación de sus grupos')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r, permisos p
 WHERE r.codigo = 'PROFESOR' AND p.codigo = 'solicitudes:revisar'
ON CONFLICT DO NOTHING;