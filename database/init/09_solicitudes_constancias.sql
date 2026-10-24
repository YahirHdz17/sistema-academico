-- Fuera de transacción (ALTER TYPE ... ADD VALUE)
ALTER TYPE tipo_documento ADD VALUE IF NOT EXISTS 'CONSTANCIA';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
              WHERE t.typname = 'tipo_solicitud' AND e.enumlabel = 'CAMBIO_GRUPO') THEN
    ALTER TYPE tipo_solicitud RENAME VALUE 'CAMBIO_GRUPO' TO 'BAJA_MATERIA';
  END IF;
END $$;

BEGIN;

-- Solicitudes: materia/grupo a la que se refiere
ALTER TABLE solicitudes
  ADD COLUMN IF NOT EXISTS grupo_id INT REFERENCES grupos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_solicitudes_grupo ON solicitudes (grupo_id);

-- Documentos: archivos generados por el sistema (constancias), guardados en la BD
ALTER TABLE documentos
  ADD COLUMN IF NOT EXISTS origen VARCHAR(10) NOT NULL DEFAULT 'ESTUDIANTE',
  ADD COLUMN IF NOT EXISTS solicitud_id INT REFERENCES solicitudes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS contenido BYTEA,
  ADD COLUMN IF NOT EXISTS folio VARCHAR(30);
ALTER TABLE documentos ALTER COLUMN ruta_archivo DROP NOT NULL;

ALTER TABLE documentos DROP CONSTRAINT IF EXISTS chk_documentos_origen;
ALTER TABLE documentos ADD CONSTRAINT chk_documentos_origen CHECK (origen IN ('ESTUDIANTE','SISTEMA'));
ALTER TABLE documentos DROP CONSTRAINT IF EXISTS chk_documentos_archivo;
ALTER TABLE documentos ADD CONSTRAINT chk_documentos_archivo
  CHECK (ruta_archivo IS NOT NULL OR contenido IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ux_documentos_folio ON documentos (folio) WHERE folio IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_documentos_solicitud ON documentos (solicitud_id);

-- Notificaciones dentro del sistema
CREATE TABLE IF NOT EXISTS notificaciones (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo     VARCHAR(150) NOT NULL,
  mensaje    TEXT,
  enlace     VARCHAR(200),
  leida      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_notif_usuario ON notificaciones (usuario_id, leida, created_at DESC);

-- Auditoría de solicitudes (documentos no se audita: guarda el PDF completo)
DROP TRIGGER IF EXISTS trg_audit_solicitudes ON solicitudes;
CREATE TRIGGER trg_audit_solicitudes AFTER INSERT OR UPDATE OR DELETE ON solicitudes
  FOR EACH ROW EXECUTE FUNCTION fn_audit_log();

COMMIT;