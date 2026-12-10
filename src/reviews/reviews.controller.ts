import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RequestUser } from '../common';
import { CurrentUser, OptionalJwtAuthGuard, Public, Role, Roles } from '../common';
import { ReviewResponseDto, WriteReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get('agents/:agentId/reviews')
  @ApiOperation({ summary: 'Client reviews of an agent, newest first' })
  @ApiOkResponse({ type: [ReviewResponseDto] })
  findForAgent(
    @Param('agentId', ParseIntPipe) agentId: number,
    @CurrentUser() user?: RequestUser,
  ): Promise<ReviewResponseDto[]> {
    return this.reviewsService.findForAgent(agentId, user);
  }

  @ApiBearerAuth()
  @Roles(Role.CLIENT)
  @Put('agents/:agentId/reviews')
  @ApiOperation({ summary: 'Write or update my review of an agent (one per client)' })
  @ApiOkResponse({ type: ReviewResponseDto })
  write(
    @Param('agentId', ParseIntPipe) agentId: number,
    @Body() dto: WriteReviewDto,
    @CurrentUser() user: RequestUser,
  ): Promise<ReviewResponseDto> {
    return this.reviewsService.write(agentId, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.CLIENT, Role.ADMIN)
  @Delete('reviews/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my review (admin: any review)' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    return this.reviewsService.remove(id, user);
  }
}
