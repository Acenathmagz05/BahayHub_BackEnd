import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { stripHtmlTags } from '../../properties/dto/create-property.dto';

export class CreateInquiryMessageDto {
  @ApiProperty({
    example: 'Yes, it is still available. Would Saturday at 10 AM work for you?',
    minLength: 1,
    maxLength: 2000,
    description: 'Reply message (HTML tags are stripped and trimmed)',
  })
  @Transform(({ value }: { value: unknown }) => stripHtmlTags(value))
  @IsString()
  @Length(1, 2000)
  message!: string;
}
