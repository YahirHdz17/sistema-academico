import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginationDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number = 20;
}

export function paginar(q: PaginationDto) {
  const limit = q.limit ?? 20;
  const page = q.page ?? 1;
  return { page, limit, offset: (page - 1) * limit };
}