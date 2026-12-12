import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Public, Role, Roles, VerifiedAgentGuard } from '../common';
import { QuerySlotsDto } from './dto/query-slots.dto';
import { AppointmentsService } from './appointments.service';
import { AppointmentResponseDto } from './dto/appointment-response.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { QueryAppointmentsDto } from './dto/query-appointments.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller()
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Roles(Role.CLIENT)
  @UseGuards(VerifiedAgentGuard)
  @Post('properties/:id/appointments')
  @ApiOperation({ summary: 'Book a property viewing appointment (client)' })
  @ApiCreatedResponse({ type: AppointmentResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid scheduling slot or payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  @ApiConflictResponse({ description: 'Viewing slot already booked' })
  async create(
    @Param('id', ParseIntPipe) propertyId: number,
    @Body() dto: CreateAppointmentDto,
    @CurrentUser() user: RequestUser,
  ): Promise<AppointmentResponseDto> {
    return this.appointmentsService.create(propertyId, dto, user);
  }

  @Public()
  @Get('properties/:id/appointment-slots')
  @ApiOperation({
    summary:
      'Viewing time slots for one day (30-minute steps, 08:00-17:30 Manila) with availability',
  })
  async slots(
    @Param('id', ParseIntPipe) propertyId: number,
    @Query() query: QuerySlotsDto,
  ): Promise<Array<{ scheduledAt: string; time: string; available: boolean }>> {
    return this.appointmentsService.availableSlots(propertyId, query.date);
  }

  @Get('appointments')
  @ApiOperation({
    summary:
      'List appointments (client: own, agent: own listings, admin: all)',
  })
  @ApiOkResponse({ type: [AppointmentResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findAll(
    @Query() query: QueryAppointmentsDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<AppointmentResponseDto[]>> {
    return this.appointmentsService.findAll(query, user);
  }

  @Get('appointments/:id')
  @ApiOperation({
    summary: 'Get appointment details (involved client, listing agent, or admin)',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to view appointment' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<AppointmentResponseDto> {
    return this.appointmentsService.findOne(id, user);
  }

  @UseGuards(VerifiedAgentGuard)
  @Patch('appointments/:id')
  @ApiOperation({
    summary:
      'Update appointment (client: reschedule/cancel own pending; agent/admin: status transitions)',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid scheduling slot or payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to update appointment' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  @ApiConflictResponse({
    description: 'Invalid status transition or viewing slot already booked',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAppointmentDto,
    @CurrentUser() user: RequestUser,
  ): Promise<AppointmentResponseDto> {
    return this.appointmentsService.update(id, dto, user);
  }

  @Roles(Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Delete('appointments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an appointment (admin cleanup only)' })
  @ApiNoContentResponse({ description: 'Appointment deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.appointmentsService.remove(id);
  }
}
