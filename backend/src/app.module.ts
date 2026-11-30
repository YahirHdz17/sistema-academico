import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from './database/database.module';
import { PerfilesModule } from './modules/perfiles/perfiles.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { RolesModule } from './modules/roles/roles.module';
import { ProfesoresModule } from './modules/profesores/profesores.module';
import { EstudiantesModule } from './modules/estudiantes/estudiantes.module';
import { GruposModule } from './modules/grupos/grupos.module';
import { CalificacionesModule } from './modules/calificaciones/calificaciones.module';
import { DocumentosModule } from './modules/documentos/documentos.module';
import { SolicitudesModule } from './modules/solicitudes/solicitudes.module';
import { AuditModule } from './modules/audit/audit.module';
import { OperacionesModule } from './modules/operaciones/operaciones.module';
import { HealthModule } from './modules/health/health.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RbacGuard } from './common/guards/rbac.guard';
import { CatalogosModule } from './modules/catalogos/catalogos.module';
import { ReticulaModule } from './modules/reticula/reticula.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { SecurityModule } from './common/security/security.module';
import { PeriodosModule } from './modules/periodos/periodos.module';


@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    DatabaseModule,
    SecurityModule,
    PerfilesModule,
    AuthModule,
    OperacionesModule,
    CatalogosModule,
    PerfilesModule,
    AuthModule,
    UsuariosModule,
    RolesModule,
    ProfesoresModule,
    EstudiantesModule,
    GruposModule,
    CalificacionesModule,
    DocumentosModule,
    SolicitudesModule,
    AuditModule,
    HealthModule,
    ReticulaModule,
    NotificacionesModule,
    PeriodosModule
  ],
  providers: [
    // Orden: 1) rate limit, 2) autenticación JWT, 3) autorización RBAC
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RbacGuard },
  ],
})
export class AppModule {}