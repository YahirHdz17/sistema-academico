import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD en el .env');
  }

  const pool = new Pool({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  try {
    const hash = await bcrypt.hash(password, 12);

    const { rows } = await pool.query(
      `INSERT INTO usuarios (email, password_hash, nombre, apellido_paterno)
       VALUES ($1, $2, 'Administrador', 'Sistema')
       ON CONFLICT (LOWER(email)) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [email, hash],
    );

    await pool.query(
      `INSERT INTO roles_usuarios (usuario_id, rol_id)
       SELECT $1, id FROM roles WHERE codigo = 'ADMIN'
       ON CONFLICT DO NOTHING`,
      [rows[0].id],
    );

    console.log(`Administrador listo: ${email}`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});