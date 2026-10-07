BEGIN;

-- ---------- Catálogos ----------
CREATE TABLE IF NOT EXISTS carreras (
    id     SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS departamentos (
    id     SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE
);

INSERT INTO carreras (nombre) VALUES
  ('Ingeniería Electromecánica'),
  ('Ingeniería Electrónica'),
  ('Ingeniería en Gestión Empresarial'),
  ('Ingeniería Industrial'),
  ('Ingeniería Química'),
  ('(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones'),
  ('Ingeniería en Sistemas Computacionales'),
  ('Ingeniería Mecatrónica'),
  ('Ingeniería en Logística')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO departamentos (nombre) VALUES
  ('Ciencias Básicas'),
  ('Sistemas y Computación'),
  ('Metal-Mecánica'),
  ('Química y Bioquímica'),
  ('Industrial'),
  ('Eléctrica y Electrónica'),
  ('Económico-Administrativas')
ON CONFLICT (nombre) DO NOTHING;

-- ---------- Un jefe por carrera ----------
CREATE TABLE IF NOT EXISTS jefes_carrera (
    id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  UUID NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
    carrera     VARCHAR(120) NOT NULL UNIQUE REFERENCES carreras(nombre) ON UPDATE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DROP TRIGGER IF EXISTS trg_audit_jefes_carrera ON jefes_carrera;
CREATE TRIGGER trg_audit_jefes_carrera AFTER INSERT OR UPDATE OR DELETE ON jefes_carrera
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log();

-- ---------- Matrícula y número de empleado autoincrementables desde 1000 ----------
CREATE SEQUENCE IF NOT EXISTS seq_matricula        START WITH 1000 MINVALUE 1000;
CREATE SEQUENCE IF NOT EXISTS seq_numero_empleado  START WITH 1000 MINVALUE 1000;
ALTER TABLE estudiantes ALTER COLUMN matricula       SET DEFAULT nextval('seq_matricula')::text;
ALTER TABLE profesores  ALTER COLUMN numero_empleado SET DEFAULT nextval('seq_numero_empleado')::text;

-- ---------- Restricciones ----------
-- Semestre máximo 12
ALTER TABLE estudiantes DROP CONSTRAINT IF EXISTS chk_estudiantes_semestre;
ALTER TABLE estudiantes ADD CONSTRAINT chk_estudiantes_semestre CHECK (semestre BETWEEN 1 AND 12);

-- Carrera y departamento deben existir en el catálogo (NOT VALID: no revisa filas antiguas)
ALTER TABLE estudiantes DROP CONSTRAINT IF EXISTS fk_estudiantes_carrera;
ALTER TABLE estudiantes ADD CONSTRAINT fk_estudiantes_carrera
    FOREIGN KEY (carrera) REFERENCES carreras(nombre) ON UPDATE CASCADE NOT VALID;

ALTER TABLE profesores DROP CONSTRAINT IF EXISTS fk_profesores_departamento;
ALTER TABLE profesores ADD CONSTRAINT fk_profesores_departamento
    FOREIGN KEY (departamento) REFERENCES departamentos(nombre) ON UPDATE CASCADE NOT VALID;

-- Teléfono: exactamente 10 dígitos
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS chk_usuarios_telefono;
ALTER TABLE usuarios ADD CONSTRAINT chk_usuarios_telefono
    CHECK (telefono IS NULL OR telefono ~ '^[0-9]{10}$') NOT VALID;

COMMIT;