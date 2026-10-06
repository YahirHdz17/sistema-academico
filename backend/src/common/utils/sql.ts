/** Construye "col = $n" solo para los campos presentes en el DTO (lista blanca en `map`). */
export function buildSet(dto: object, map: Record<string, string>) {
  const sets: string[] = [];
  const params: any[] = [];
  for (const [campo, columna] of Object.entries(map)) {
    const valor = (dto as any)[campo];
    if (valor !== undefined) {
      params.push(valor);
      sets.push(`${columna} = $${params.length}`);
    }
  }
  return { sets, params };
}

/** Constructor de WHERE parametrizado. Cada '?' de la condición se reemplaza por el mismo $n. */
export class Where {
  private conds: string[] = [];
  readonly params: any[] = [];

  add(cond: string, value: any): this {
    this.params.push(value);
    this.conds.push(cond.replace(/\?/g, `$${this.params.length}`));
    return this;
  }

  get sql(): string {
    return this.conds.length ? 'WHERE ' + this.conds.join(' AND ') : '';
  }
}