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
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Role, Roles, VerifiedAgentGuard } from '../common';
import {
  CreateOfferDto,
  OfferResponseDto,
  QueryOffersDto,
  UpdateOfferDto,
} from './dto/offer.dto';
import { OffersService } from './offers.service';

@ApiTags('Offers')
@ApiBearerAuth()
@Controller()
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Roles(Role.CLIENT)
  @UseGuards(VerifiedAgentGuard)
  @Post('properties/:id/offers')
  @ApiOperation({ summary: 'Make a price offer on a listing (client; recorded only)' })
  @ApiOkResponse({ type: OfferResponseDto })
  create(
    @Param('id', ParseIntPipe) propertyId: number,
    @Body() dto: CreateOfferDto,
    @CurrentUser() user: RequestUser,
  ): Promise<OfferResponseDto> {
    return this.offersService.create(propertyId, dto, user);
  }

  @Get('offers')
  @ApiOperation({ summary: 'Offers (client: own; agent: on own listings; admin: all)' })
  @ApiOkResponse({ type: [OfferResponseDto] })
  findAll(
    @Query() query: QueryOffersDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<OfferResponseDto[]>> {
    return this.offersService.findAll(query, user);
  }

  @Get('offers/:id')
  @ApiOperation({ summary: 'One offer' })
  @ApiOkResponse({ type: OfferResponseDto })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<OfferResponseDto> {
    return this.offersService.findOne(id, user);
  }

  @UseGuards(VerifiedAgentGuard)
  @Patch('offers/:id')
  @ApiOperation({
    summary:
      'Agent/admin: counter, accept or decline. Buyer: withdraw, or accept a counter-offer.',
  })
  @ApiOkResponse({ type: OfferResponseDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOfferDto,
    @CurrentUser() user: RequestUser,
  ): Promise<OfferResponseDto> {
    return this.offersService.update(id, dto, user);
  }
}
