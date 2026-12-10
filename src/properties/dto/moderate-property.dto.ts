import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, ValidateIf } from 'class-validator';
import { ModerationStatus } from '../enums/property.enum';

export const MODERATION_DECISIONS = [
  ModerationStatus.PUBLISHED,
  ModerationStatus.NEEDS_REVISION,
  ModerationStatus.REJECTED,
] as const;

/** Admin listing review: publish, ask for changes, or reject. */
export class ModeratePropertyDto {
  @ApiProperty({ enum: MODERATION_DECISIONS, example: ModerationStatus.PUBLISHED })
  @IsIn(MODERATION_DECISIONS)
  status!: (typeof MODERATION_DECISIONS)[number];

  @ApiPropertyOptional({
    example: 'Please add photos of the kitchen and bathroom.',
    description: 'Required for needs_revision and rejected',
  })
  @ValidateIf(
    (o: ModeratePropertyDto) => o.status !== ModerationStatus.PUBLISHED,
  )
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 500)
  note?: string;
}
