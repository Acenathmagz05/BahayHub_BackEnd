import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { PropertyStatus } from '../enums/property.enum';

export class UpdatePropertyStatusDto {
  @ApiProperty({ enum: PropertyStatus, example: PropertyStatus.RESERVED })
  @IsEnum(PropertyStatus)
  status!: PropertyStatus;
}
