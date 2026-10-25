import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import ProtectedRoute from './ProtectedRoute';
import { homeFor } from './roleRoutes';

import EstudianteLayout from '@/layouts/EstudianteLayout';
import ProfesorLayout from '@/layouts/ProfesorLayout';
import JefeCarreraLayout from '@/layouts/JefeCarreraLayout';
import AdminLayout from '@/layouts/AdminLayout';

import Login from '@/pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import NotFound from '@/pages/NotFound';
import NoAutorizado from '@/pages/NoAutorizado';
import Placeholder from '@/pages/Placeholder';

import Dashboard from '@/pages/estudiante/Dashboard';
import Kardex from '@/pages/estudiante/Kardex';
import MisDocumentos from '@/pages/estudiante/MisDocumentos';
import MisSolicitudes from '@/pages/estudiante/MisSolicitudes';

import MisGrupos from '@/pages/profesor/MisGrupos';
import ListaAlumnos from '@/pages/profesor/ListaAlumnos';
import CapturaCalificaciones from '@/pages/profesor/CapturaCalificaciones';
import SolicitudesRevision from '@/pages/profesor/SolicitudesRevision';

import GestionProfesores from '@/pages/jefe-carrera/GestionProfesores';
import GestionGrupos from '@/pages/jefe-carrera/GestionGrupos';
import AsignacionAlumnos from '@/pages/jefe-carrera/AsignacionAlumnos';
import SolicitudesJefe from '@/pages/jefe-carrera/Solicitudes';

import Usuarios from '@/pages/admin/Usuarios';
import RolesPermisos from '@/pages/admin/RolesPermisos';
import AuditLogs from '@/pages/admin/AuditLogs';
import Perfil from '@/pages/Perfil';

import { CierrePeriodo, CorreccionCalificaciones } from '@/pages/admin/OperacionesCondicionadas';
import CuentasBloqueadas from '@/pages/admin/CuentasBloqueadas';
import Reticula from '@/pages/jefe-carrera/Reticula';
import ImportarAlumnos from '@/pages/jefe-carrera/ImportarAlumnos';

// Si ya hay sesión, las páginas públicas redirigen al inicio del rol.
function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (user) {
    return <Navigate to={homeFor(user.roles)} replace />;
  }

  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) return null;

  return (
    <Navigate
      to={user ? homeFor(user.roles) : '/login'}
      replace
    />
  );
}

// Páginas temporales del proyecto.
const ph = (titulo: string) => <Placeholder titulo={titulo} />;

export default function AppRouter() {
  return (
    <Routes>
      {/* ---------- RUTAS PÚBLICAS ---------- */}

      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />

      <Route
        path="/forgot-password"
        element={
          <PublicOnly>
            <ForgotPassword />
          </PublicOnly>
        }
      />

      <Route
        path="/reset-password"
        element={
          <PublicOnly>
            <ResetPassword />
          </PublicOnly>
        }
      />

      <Route
        path="/"
        element={<RootRedirect />}
      />

      {/* ---------- ESTUDIANTE ---------- */}

      <Route
        path="/estudiante"
        element={<ProtectedRoute allowedRoles={['ESTUDIANTE']} />}
      >
        <Route element={<EstudianteLayout />}>
          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="kardex" element={<Kardex />} />
          <Route path="documentos" element={<MisDocumentos />} />
          <Route path="solicitudes" element={<MisSolicitudes />} />
          <Route path="perfil" element={<Perfil />} />
        </Route>
      </Route>

      {/* ---------- PROFESOR ---------- */}

      <Route
        path="/profesor"
        element={<ProtectedRoute allowedRoles={['PROFESOR']} />}
      >
        <Route element={<ProfesorLayout />}>
          <Route
            index
            element={<Navigate to="grupos" replace />}
          />
          <Route path="grupos" element={<MisGrupos />} />
          <Route
            path="grupos/:grupoId/calificaciones"
            element={<CapturaCalificaciones />}
          />
          <Route
            path="grupos/:grupoId/alumnos"
            element={<ListaAlumnos />}
          />
          <Route path="perfil" element={<Perfil />} />
          <Route path="solicitudes" element={<SolicitudesRevision />} />
        </Route>
      </Route>

      {/* ---------- JEFE DE CARRERA ---------- */}

      <Route
        path="/jefe-carrera"
        element={<ProtectedRoute allowedRoles={['JEFE_CARRERA']} />}
      >
        <Route element={<JefeCarreraLayout />}>
          <Route
            index
            element={<Navigate to="profesores" replace />}
          />
          <Route path="profesores" element={<GestionProfesores />} />
          <Route path="grupos" element={<GestionGrupos />} />
          <Route path="asignacion" element={<AsignacionAlumnos />} />
          <Route path="reticula" element={<Reticula />} />
          <Route path="importar-alumnos" element={<ImportarAlumnos />} />
          <Route path="perfil" element={<Perfil />} />
          <Route path="solicitudes" element={<SolicitudesJefe />} />
        </Route>
      </Route>

      {/* ---------- ADMINISTRADOR ---------- */}

      <Route
        path="/admin"
        element={<ProtectedRoute allowedRoles={['ADMIN']} />}
      >
        <Route element={<AdminLayout />}>
          <Route
            index
            element={<Navigate to="usuarios" replace />}
          />
          <Route path="usuarios" element={<Usuarios />} />
          <Route path="roles" element={<RolesPermisos />} />
          <Route path="bloqueadas" element={<CuentasBloqueadas />} />
          <Route path="periodos" element={<CierrePeriodo />} />
          <Route path="calificaciones" element={<CorreccionCalificaciones />} />
          <Route path="operaciones" element={<Navigate to="/admin/periodos" replace />} />
          <Route path="audit" element={<AuditLogs />} />
          <Route path="perfil" element={<Perfil />} />
        </Route>
      </Route>

      {/* ---------- OTRAS RUTAS ---------- */}

      <Route
        path="/no-autorizado"
        element={<NoAutorizado />}
      />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}