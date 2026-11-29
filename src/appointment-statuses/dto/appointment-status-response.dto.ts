import { ApiProperty } from '@nestjs/swagger';

export class AppointmentStatusResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'pending' })
  name!: string;

  @ApiProperty({ example: 'Pending' })
  label!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Viewing request awaiting agent confirmation',
  })
  description!: string | null;

  @ApiProperty({ example: false })
  isFinal!: boolean;

  @ApiProperty({ example: 1 })
  sortOrder!: number;
}
