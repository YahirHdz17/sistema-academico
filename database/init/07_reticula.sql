BEGIN;

CREATE TABLE IF NOT EXISTS materias (
    id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    carrera     VARCHAR(120) NOT NULL REFERENCES carreras(nombre) ON UPDATE CASCADE,
    nombre      VARCHAR(150) NOT NULL,
    semestre    SMALLINT     NOT NULL CHECK (semestre BETWEEN 1 AND 12),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_materias_carrera_nombre ON materias (carrera, LOWER(nombre));
CREATE INDEX IF NOT EXISTS ix_materias_carrera ON materias (carrera, semestre);

DROP TRIGGER IF EXISTS trg_materias_updated ON materias;
CREATE TRIGGER trg_materias_updated BEFORE UPDATE ON materias
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

ALTER TABLE grupos ADD COLUMN IF NOT EXISTS materia_id INT REFERENCES materias(id);
CREATE INDEX IF NOT EXISTS ix_grupos_materia ON grupos (materia_id);

-- Auditoría: solo crea el trigger si la tabla aún no tiene uno de fn_audit_log
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['materias', 'grupos', 'inscripciones_grupos'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger tg
       WHERE tg.tgrelid = t::regclass AND NOT tg.tgisinternal
         AND tg.tgfoid = 'fn_audit_log'::regproc
    ) THEN
      EXECUTE format(
        'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON %I
           FOR EACH ROW EXECUTE FUNCTION fn_audit_log()', t, t);
    END IF;
  END LOOP;
END $$;

INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  ('reticula:gestionar', 'reticula', 'Importar y editar la retícula de una carrera'),
  ('usuarios:importar',  'usuarios', 'Alta masiva de usuarios por archivo CSV')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM (VALUES
  ('JEFE_CARRERA', 'reticula:gestionar'),
  ('ADMIN',        'reticula:gestionar'),
  ('JEFE_CARRERA', 'usuarios:importar'),
  ('ADMIN',        'usuarios:importar')
) AS m(rol, permiso)
JOIN roles    r ON r.codigo = m.rol
JOIN permisos p ON p.codigo = m.permiso
ON CONFLICT DO NOTHING;

COMMIT;