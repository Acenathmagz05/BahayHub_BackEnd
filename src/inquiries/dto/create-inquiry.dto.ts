import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { stripHtmlTags } from '../../properties/dto/create-property.dto';

export class CreateInquiryDto {
  @ApiProperty({
    example:
      'Hello, is this house in Libertad still available for viewing this weekend?',
    minLength: 10,
    maxLength: 2000,
    description: 'Initial inquiry message (HTML tags are stripped and trimmed)',
  })
  @Transform(({ value }: { value: unknown }) => stripHtmlTags(value))
  @IsString()
  @Length(10, 2000)
  message!: string;
}
