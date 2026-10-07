-- =====================================================================
-- SISTEMA ACADÉMICO - ESQUEMA POSTGRESQL
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- TIPOS ENUMERADOS
-- ---------------------------------------------------------------------
CREATE TYPE estatus_estudiante   AS ENUM ('ACTIVO', 'INACTIVO', 'EGRESADO', 'BAJA');
CREATE TYPE estatus_documento    AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');
CREATE TYPE estatus_solicitud    AS ENUM ('PENDIENTE', 'EN_REVISION', 'APROBADA', 'RECHAZADA', 'CANCELADA');
CREATE TYPE tipo_solicitud       AS ENUM ('CONSTANCIA', 'REVISION_CALIFICACION', 'BAJA_TEMPORAL', 'CAMBIO_GRUPO', 'OTRA');
CREATE TYPE tipo_documento       AS ENUM ('ACTA_NACIMIENTO', 'CURP', 'COMPROBANTE_DOMICILIO', 'CERTIFICADO_BACHILLERATO', 'IDENTIFICACION', 'OTRO');
CREATE TYPE accion_auditoria     AS ENUM ('INSERT', 'UPDATE', 'DELETE');

-- ---------------------------------------------------------------------
-- FUNCIÓN GENÉRICA: actualizar updated_at
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- ROLES Y PERMISOS
-- ---------------------------------------------------------------------
CREATE TABLE roles (
    id           SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo       VARCHAR(30)  NOT NULL UNIQUE,
    nombre       VARCHAR(80)  NOT NULL,
    descripcion  TEXT,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE permisos (
    id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo       VARCHAR(80)  NOT NULL UNIQUE,   -- ej. 'calificaciones:editar'
    modulo       VARCHAR(50)  NOT NULL,
    descripcion  TEXT,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE roles_permisos (
    rol_id      SMALLINT NOT NULL REFERENCES roles(id)    ON DELETE CASCADE,
    permiso_id  INT      NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
    PRIMARY KEY (rol_id, permiso_id)
);

-- ---------------------------------------------------------------------
-- USUARIOS
-- ---------------------------------------------------------------------
CREATE TABLE usuarios (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             VARCHAR(150) NOT NULL,
    password_hash     VARCHAR(255) NOT NULL,
    nombre            VARCHAR(100) NOT NULL,
    apellido_paterno  VARCHAR(100) NOT NULL,
    apellido_materno  VARCHAR(100),
    telefono          VARCHAR(20),
    activo            BOOLEAN      NOT NULL DEFAULT TRUE,
    refresh_token_hash VARCHAR(255),
    ultimo_login      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_usuarios_email CHECK (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
);
-- Email único sin distinguir mayúsculas
CREATE UNIQUE INDEX ux_usuarios_email_lower ON usuarios (LOWER(email));
CREATE TRIGGER trg_usuarios_updated BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE roles_usuarios (
    usuario_id   UUID     NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    rol_id       SMALLINT NOT NULL REFERENCES roles(id)    ON DELETE RESTRICT,
    asignado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (usuario_id, rol_id)
);
CREATE INDEX ix_roles_usuarios_rol ON roles_usuarios (rol_id);

-- ---------------------------------------------------------------------
-- PROFESORES Y ESTUDIANTES
-- ---------------------------------------------------------------------
CREATE TABLE profesores (
    id               INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id       UUID NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
    numero_empleado  VARCHAR(20) NOT NULL UNIQUE,
    departamento     VARCHAR(100),
    especialidad     VARCHAR(100),
    activo           BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_alta       DATE    NOT NULL DEFAULT CURRENT_DATE,
    fecha_baja       DATE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_profesores_baja CHECK (fecha_baja IS NULL OR fecha_baja >= fecha_alta)
);
CREATE TRIGGER trg_profesores_updated BEFORE UPDATE ON profesores
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE estudiantes (
    id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id    UUID NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
    matricula     VARCHAR(20) NOT NULL UNIQUE,
    carrera       VARCHAR(120) NOT NULL,
    semestre      SMALLINT NOT NULL DEFAULT 1,
    estatus       estatus_estudiante NOT NULL DEFAULT 'ACTIVO',
    fecha_ingreso DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_estudiantes_semestre CHECK (semestre BETWEEN 1 AND 14)
);
CREATE INDEX ix_estudiantes_carrera ON estudiantes (carrera);
CREATE TRIGGER trg_estudiantes_updated BEFORE UPDATE ON estudiantes
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ---------------------------------------------------------------------
-- GRUPOS E INSCRIPCIONES
-- ---------------------------------------------------------------------
CREATE TABLE grupos (
    id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave        VARCHAR(20)  NOT NULL,
    materia      VARCHAR(150) NOT NULL,
    carrera      VARCHAR(120) NOT NULL,
    periodo      VARCHAR(20)  NOT NULL,           -- ej. '2026-2'
    profesor_id  INT REFERENCES profesores(id) ON DELETE SET NULL,
    cupo_maximo  SMALLINT NOT NULL DEFAULT 40,
    activo       BOOLEAN  NOT NULL DEFAULT TRUE,
    creado_por   UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_grupos_clave_periodo UNIQUE (clave, periodo),
    CONSTRAINT chk_grupos_cupo CHECK (cupo_maximo > 0)
);
CREATE INDEX ix_grupos_profesor ON grupos (profesor_id);
CREATE INDEX ix_grupos_periodo  ON grupos (periodo);
CREATE TRIGGER trg_grupos_updated BEFORE UPDATE ON grupos
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE inscripciones_grupos (
    id             INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    grupo_id       INT NOT NULL REFERENCES grupos(id)      ON DELETE CASCADE,
    estudiante_id  INT NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
    asignado_por   UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_inscripcion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_inscripcion_grupo_estudiante UNIQUE (grupo_id, estudiante_id)
);
CREATE INDEX ix_inscripciones_estudiante ON inscripciones_grupos (estudiante_id);

-- ---------------------------------------------------------------------
-- CALIFICACIONES (una fila por alumno/grupo)
-- ---------------------------------------------------------------------
CREATE TABLE calificaciones (
    id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inscripcion_id  INT NOT NULL REFERENCES inscripciones_grupos(id) ON DELETE CASCADE,
    parcial_1       NUMERIC(5,2),
    parcial_2       NUMERIC(5,2),
    parcial_3       NUMERIC(5,2),
    parcial_4       NUMERIC(5,2),
    parcial_5       NUMERIC(5,2),
    final           NUMERIC(5,2),
    observaciones   TEXT,
    registrado_por  UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Evita calificaciones duplicadas por alumno/grupo
    CONSTRAINT uq_calificaciones_inscripcion UNIQUE (inscripcion_id),
    CONSTRAINT chk_cal_parcial_1 CHECK (parcial_1 IS NULL OR parcial_1 BETWEEN 0 AND 100),
    CONSTRAINT chk_cal_parcial_2 CHECK (parcial_2 IS NULL OR parcial_2 BETWEEN 0 AND 100),
    CONSTRAINT chk_cal_parcial_3 CHECK (parcial_3 IS NULL OR parcial_3 BETWEEN 0 AND 100),
    CONSTRAINT chk_cal_parcial_4 CHECK (parcial_4 IS NULL OR parcial_4 BETWEEN 0 AND 100),
    CONSTRAINT chk_cal_parcial_5 CHECK (parcial_5 IS NULL OR parcial_5 BETWEEN 0 AND 100),
    CONSTRAINT chk_cal_final     CHECK (final     IS NULL OR final     BETWEEN 0 AND 100)
);
CREATE TRIGGER trg_calificaciones_updated BEFORE UPDATE ON calificaciones
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ---------------------------------------------------------------------
-- DOCUMENTOS
-- ---------------------------------------------------------------------
CREATE TABLE documentos (
    id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id   INT NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
    tipo            tipo_documento NOT NULL DEFAULT 'OTRO',
    nombre_original VARCHAR(255) NOT NULL,
    ruta_archivo    VARCHAR(500) NOT NULL,
    mime_type       VARCHAR(100) NOT NULL,
    tamano_bytes    BIGINT NOT NULL,
    estatus         estatus_documento NOT NULL DEFAULT 'PENDIENTE',
    revisado_por    UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    comentarios     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_documentos_tamano CHECK (tamano_bytes > 0 AND tamano_bytes <= 10485760) -- 10 MB
);
CREATE INDEX ix_documentos_estudiante ON documentos (estudiante_id);
CREATE INDEX ix_documentos_estatus    ON documentos (estatus);
CREATE TRIGGER trg_documentos_updated BEFORE UPDATE ON documentos
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ---------------------------------------------------------------------
-- SOLICITUDES
-- ---------------------------------------------------------------------
CREATE TABLE solicitudes (
    id             INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id  INT NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
    tipo           tipo_solicitud NOT NULL,
    asunto         VARCHAR(200) NOT NULL,
    descripcion    TEXT,
    estatus        estatus_solicitud NOT NULL DEFAULT 'PENDIENTE',
    respuesta      TEXT,
    resuelto_por   UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    resuelto_en    TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_solicitudes_resolucion CHECK (
        (estatus IN ('APROBADA','RECHAZADA') AND resuelto_en IS NOT NULL)
        OR estatus NOT IN ('APROBADA','RECHAZADA')
    )
);
CREATE INDEX ix_solicitudes_estudiante ON solicitudes (estudiante_id);
CREATE INDEX ix_solicitudes_estatus    ON solicitudes (estatus);
CREATE TRIGGER trg_solicitudes_updated BEFORE UPDATE ON solicitudes
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ---------------------------------------------------------------------
-- AUDITORÍA
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tabla        VARCHAR(63)      NOT NULL,
    registro_id  TEXT,
    accion       accion_auditoria NOT NULL,
    old_data     JSONB,
    new_data     JSONB,
    usuario_id   UUID,            -- sin FK a propósito: el log debe sobrevivir al usuario
    ip_origen    INET,
    created_at   TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_audit_tabla_registro ON audit_logs (tabla, registro_id);
CREATE INDEX ix_audit_usuario        ON audit_logs (usuario_id);
CREATE INDEX ix_audit_created_at     ON audit_logs (created_at DESC);
CREATE INDEX ix_audit_new_data_gin   ON audit_logs USING GIN (new_data);

-- ---------------------------------------------------------------------
-- TRIGGER GENÉRICO DE AUDITORÍA
-- El backend debe ejecutar dentro de cada transacción:
--   SELECT set_config('app.current_user_id', '<uuid>', true);
--   SELECT set_config('app.current_ip', '<ip>', true);
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_audit_log()
RETURNS TRIGGER AS $$
DECLARE
    v_user_id  UUID;
    v_ip       INET;
    v_old      JSONB;
    v_new      JSONB;
    v_registro TEXT;
BEGIN
    BEGIN
        v_user_id := NULLIF(current_setting('app.current_user_id', true), '')::UUID;
    EXCEPTION WHEN OTHERS THEN
        v_user_id := NULL;
    END;

    BEGIN
        v_ip := NULLIF(current_setting('app.current_ip', true), '')::INET;
    EXCEPTION WHEN OTHERS THEN
        v_ip := NULL;
    END;

    IF TG_OP = 'INSERT' THEN
        v_new := to_jsonb(NEW);
        v_registro := v_new ->> 'id';
    ELSIF TG_OP = 'UPDATE' THEN
        v_old := to_jsonb(OLD);
        v_new := to_jsonb(NEW);
        v_registro := v_new ->> 'id';
        -- Si no hubo cambios reales, no se registra
        IF v_old = v_new THEN
            RETURN NEW;
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        v_old := to_jsonb(OLD);
        v_registro := v_old ->> 'id';
    END IF;

    INSERT INTO audit_logs (tabla, registro_id, accion, old_data, new_data, usuario_id, ip_origen)
    VALUES (TG_TABLE_NAME, v_registro, TG_OP::accion_auditoria, v_old, v_new, v_user_id, v_ip);

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_calificaciones
    AFTER INSERT OR UPDATE OR DELETE ON calificaciones
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log();

COMMIT;