/** Payload del Access Token JWT */
export interface JwtPayload {
  sub: string;       // = user_id (claim estándar)
  user_id: string;
  email: string;
  roles: string[];   // ej. ['PROFESOR']
  iat?: number;
  exp?: number;
}

/** Payload del Refresh Token (firmado con otro secreto) */
export interface RefreshPayload {
  sub: string;
  user_id: string;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

/** Usuario autenticado adjunto a request.user */
export interface AuthUser {
  userId: string;
  email: string;
  roles: string[];
  permisos: string[];
}