import {
  Body,
  Controller,
  Get,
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Role, Roles, VerifiedAgentGuard } from '../common';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { QueryReservationsDto } from './dto/query-reservations.dto';
import { ReservationResponseDto } from './dto/reservation-response.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('Reservations')
@ApiBearerAuth()
@Controller()
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Roles(Role.CLIENT)
  @UseGuards(VerifiedAgentGuard)
  @Post('properties/:id/reservations')
  @ApiOperation({ summary: 'Request a property reservation (client)' })
  @ApiCreatedResponse({ type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid request payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  @ApiConflictResponse({
    description: 'PROPERTY_NOT_RESERVABLE or RESERVATION_ALREADY_PENDING',
  })
  async create(
    @Param('id', ParseIntPipe) propertyId: number,
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: RequestUser,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.create(propertyId, dto, user);
  }

  @Get('reservations')
  @ApiOperation({
    summary:
      'List reservations (client: own, agent: own listings, admin: all)',
  })
  @ApiOkResponse({ type: [ReservationResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findAll(
    @Query() query: QueryReservationsDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<ReservationResponseDto[]>> {
    return this.reservationsService.findAll(query, user);
  }

  @Get('reservations/:id')
  @ApiOperation({
    summary: 'Get reservation details (involved client, listing agent, or admin)',
  })
  @ApiOkResponse({ type: ReservationResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to view reservation' })
  @ApiNotFoundResponse({ description: 'Reservation not found' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.findOne(id, user);
  }

  @UseGuards(VerifiedAgentGuard)
  @Patch('reservations/:id')
  @ApiOperation({
    summary:
      'Change status. Owning agent or admin: confirm or decline a pending request, cancel a confirmed one. Client: cancel own request.',
  })
  @ApiOkResponse({ type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid status or payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to update reservation' })
  @ApiNotFoundResponse({ description: 'Reservation not found' })
  @ApiConflictResponse({
    description:
      'Invalid status transition or property already has a confirmed reservation',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() user: RequestUser,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.update(id, dto, user);
  }
}
