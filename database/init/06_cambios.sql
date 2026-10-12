ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS intentos_fallidos SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bloqueado_hasta TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS debe_cambiar_password BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS eventos_seguridad (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id UUID, email VARCHAR(150), evento VARCHAR(40) NOT NULL,
  ip INET, detalle JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE eventos_seguridad ADD COLUMN IF NOT EXISTS modulo VARCHAR(40);
CREATE INDEX IF NOT EXISTS ix_eventos_evento_fecha ON eventos_seguridad (evento, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_eventos_email ON eventos_seguridad (LOWER(email));