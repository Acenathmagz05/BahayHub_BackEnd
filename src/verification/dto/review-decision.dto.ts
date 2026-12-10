import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, ValidateIf } from 'class-validator';

export class ReviewDecisionDto {
  @ApiProperty({ enum: ['verified', 'rejected'], example: 'verified' })
  @IsIn(['verified', 'rejected'])
  decision!: 'verified' | 'rejected';

  @ApiPropertyOptional({
    example: 'ID photo is blurry. Please upload a clearer copy.',
    description: 'Required when rejecting',
  })
  @ValidateIf((o: ReviewDecisionDto) => o.decision === 'rejected')
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 255)
  reason?: string;
}

export class DocumentDecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected'], example: 'approved' })
  @IsIn(['approved', 'rejected'])
  status!: 'approved' | 'rejected';

  @ApiPropertyOptional({ example: 'Clearance is older than 6 months.' })
  @ValidateIf((o: DocumentDecisionDto) => o.status === 'rejected')
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 255)
  reason?: string;
}
