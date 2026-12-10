import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { ErrorCode, Public } from '../common';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Liveness with a database ping. Render's health check and uptime monitors
   * call it; the front-end calls it first to wake a sleeping free instance.
   */
  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Health check with database ping (200 or 503)' })
  @ApiOkResponse({ description: '{ status: "ok", database: "up", uptimeSeconds, timestamp }' })
  @ApiServiceUnavailableResponse({ description: 'Database unreachable' })
  async check(): Promise<{
    status: 'ok';
    database: 'up';
    uptimeSeconds: number;
    timestamp: string;
  }> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Database is unreachable',
      });
    }
    return {
      status: 'ok',
      database: 'up',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
