import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common';
import { MetaService } from './meta.service';

@ApiTags('Meta')
@Controller('meta')
export class MetaController {
  constructor(private readonly metaService: MetaService) {}

  @Public()
  @Get('barangays')
  @ApiOperation({ summary: 'List all 86 official Butuan City barangays' })
  @ApiOkResponse({ type: [String] })
  getBarangays(): string[] {
    return this.metaService.getBarangays();
  }
}
