import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common';
import { AppointmentStatusesService } from './appointment-statuses.service';
import { AppointmentStatusResponseDto } from './dto/appointment-status-response.dto';

@ApiTags('Appointment Statuses')
@Controller('appointment-statuses')
export class AppointmentStatusesController {
  constructor(
    private readonly appointmentStatusesService: AppointmentStatusesService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all appointment statuses' })
  @ApiOkResponse({ type: [AppointmentStatusResponseDto] })
  async findAll(): Promise<AppointmentStatusResponseDto[]> {
    return this.appointmentStatusesService.findAll();
  }
}
