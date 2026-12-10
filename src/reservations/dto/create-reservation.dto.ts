import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * The client comes from the token and the listing from the route, so a body
 * with status, clientId or propertyId is rejected (400) by the global pipe.
 */
export class CreateReservationDto {
  @ApiPropertyOptional({
    example: 5,
    description: 'The viewing this request follows (must be mine, same listing, pending or confirmed)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId?: number;

  @ApiPropertyOptional({
    example: 'I would like to reserve this unit.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value,
  )
  @IsString()
  @MaxLength(500)
  note?: string;
}
