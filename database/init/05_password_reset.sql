
-- Recuperación de contraseñas
-- Sistema Académico

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    usuario_id UUID NOT NULL
        REFERENCES usuarios(id) ON DELETE CASCADE,

    token_hash VARCHAR(64) NOT NULL UNIQUE,

    expires_at TIMESTAMPTZ NOT NULL,

    used_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Búsqueda eficiente de tokens
CREATE INDEX IF NOT EXISTS ix_password_reset_token_hash
ON password_reset_tokens (token_hash);

-- Consultas de recuperación por usuario
CREATE INDEX IF NOT EXISTS ix_password_reset_usuario
ON password_reset_tokens (usuario_id);
