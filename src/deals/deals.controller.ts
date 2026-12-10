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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Role, Roles } from '../common';
import { DealsService } from './deals.service';
import {
  CreatePaymentRecordDto,
  DealSummaryDto,
  PaymentRecordResponseDto,
  QueryPaymentRecordsDto,
  UpdatePaymentRecordDto,
} from './dto/payment-record.dto';

/**
 * Payment log / My deals / commission summary. Display-only demo records:
 * no gateway, no money movement.
 */
@ApiTags('Deals (payment records, display only)')
@ApiBearerAuth()
@Controller('payment-records')
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Roles(Role.AGENT, Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'Payment log (admin: all; agent: own deals)' })
  @ApiOkResponse({ type: [PaymentRecordResponseDto] })
  findAll(
    @Query() query: QueryPaymentRecordsDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<PaymentRecordResponseDto[]>> {
    return this.dealsService.findAll(query, user);
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @Get('summary')
  @ApiOperation({
    summary: 'Totals, commission per agent and paid sales for the last 8 weeks',
  })
  @ApiOkResponse({ type: DealSummaryDto })
  summary(@CurrentUser() user: RequestUser): Promise<DealSummaryDto> {
    return this.dealsService.summary(user);
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @Get(':id')
  @ApiOkResponse({ type: PaymentRecordResponseDto })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<PaymentRecordResponseDto> {
    return this.dealsService.findOne(id, user);
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Record a deal (starts pending; commission computed by the server)' })
  @ApiOkResponse({ type: PaymentRecordResponseDto })
  create(
    @Body() dto: CreatePaymentRecordDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaymentRecordResponseDto> {
    return this.dealsService.create(dto, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Admin: mark pending, paid or refunded; edit notes' })
  @ApiOkResponse({ type: PaymentRecordResponseDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePaymentRecordDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaymentRecordResponseDto> {
    return this.dealsService.update(id, dto, user);
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    return this.dealsService.remove(id, user);
  }
}
