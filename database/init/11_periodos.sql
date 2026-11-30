BEGIN;

CREATE TABLE IF NOT EXISTS periodos (
  id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tipo        VARCHAR(7)  NOT NULL CHECK (tipo IN ('ENE-JUN','AGO-DIC')),
  anio        SMALLINT    NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  nombre      VARCHAR(20) NOT NULL UNIQUE,          -- 'AGO-DIC 2026' (igual a grupos.periodo)
  activo      BOOLEAN     NOT NULL DEFAULT TRUE,
  abierto_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  abierto_por UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  cerrado_en  TIMESTAMPTZ,
  cerrado_por UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  UNIQUE (tipo, anio)
);
-- Solo un periodo activo a la vez
CREATE UNIQUE INDEX IF NOT EXISTS ux_periodo_activo ON periodos (activo) WHERE activo;

CREATE TABLE IF NOT EXISTS kardex_historial (
  id               INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  estudiante_id    INT NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
  grupo_id         INT REFERENCES grupos(id) ON DELETE SET NULL,
  materia_id       INT REFERENCES materias(id) ON DELETE SET NULL,
  periodo          VARCHAR(20)  NOT NULL,
  clave            VARCHAR(20)  NOT NULL,
  materia          VARCHAR(150) NOT NULL,
  semestre_cursado SMALLINT     NOT NULL,
  final            NUMERIC(5,2) NOT NULL CHECK (final BETWEEN 0 AND 100),
  detalle          JSONB,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (estudiante_id, periodo, clave)
);
CREATE INDEX IF NOT EXISTS ix_kardex_estudiante ON kardex_historial (estudiante_id, periodo);
CREATE INDEX IF NOT EXISTS ix_kardex_materia    ON kardex_historial (estudiante_id, materia_id);

DROP TRIGGER IF EXISTS trg_audit_periodos ON periodos;
CREATE TRIGGER trg_audit_periodos AFTER INSERT OR UPDATE OR DELETE ON periodos
  FOR EACH ROW EXECUTE FUNCTION fn_audit_log();
DROP TRIGGER IF EXISTS trg_audit_kardex ON kardex_historial;
CREATE TRIGGER trg_audit_kardex AFTER INSERT OR UPDATE OR DELETE ON kardex_historial
  FOR EACH ROW EXECUTE FUNCTION fn_audit_log();

-- Periodo vigente inicial: el de tus grupos actuales
INSERT INTO periodos (tipo, anio, nombre, activo)
SELECT 'AGO-DIC', 2026, 'AGO-DIC 2026', TRUE
 WHERE NOT EXISTS (SELECT 1 FROM periodos);

COMMIT;
