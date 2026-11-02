import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';

const OPCIONES = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    const h: unknown = await argon2.hash(password, OPCIONES);
    return typeof h === 'string' ? h : Buffer.from(h as Uint8Array).toString('utf8');
  }

  async verificar(hash: string, password: string): Promise<boolean> {
    try {
      if (hash.startsWith('$argon2')) return await argon2.verify(hash, password);
      return await bcrypt.compare(password, hash);
    } catch {
      return false;
    }
  }

  necesitaRehash(hash: string): boolean {
    return !hash.startsWith('$argon2') || argon2.needsRehash(hash, OPCIONES);
  }
}