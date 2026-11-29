import { ApiProperty } from '@nestjs/swagger';

export class PropertyImageResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  propertyId!: number;

  @ApiProperty({
    example:
      'https://res.cloudinary.com/demo/image/upload/bahayhub/properties/1/uuid.jpg',
  })
  imageUrl!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Front facade',
  })
  caption!: string | null;

  @ApiProperty({ example: true })
  isPrimary!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}
