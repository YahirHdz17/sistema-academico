import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators';
import { DatabaseService } from '../../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  /** GET /api/health: sin autenticación ni rate limit (lo usan Docker/monitoreo) */
  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    try {
      await this.db.query('SELECT 1');
      return { status: 'ok', db: 'up', uptime: Math.round(process.uptime()) };
    } catch {
      throw new ServiceUnavailableException({ statusCode: 503, status: 'error', db: 'down' });
    }
  }
}