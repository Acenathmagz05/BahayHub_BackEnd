import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Role } from '../../common';

const clean = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value;

export const MAX_MESSAGE_LENGTH = 500;

export class StartConversationDto {
  @ApiProperty({ example: 3, description: 'The other person (must have a different role)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiPropertyOptional({ example: 12, description: 'Listing the conversation is about' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  propertyId?: number;

  @ApiPropertyOptional({ example: 'Viewing request', maxLength: 60 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(60)
  topic?: string;

  @ApiPropertyOptional({ example: 'Hi! Is the 2BR unit still available?', maxLength: 500 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(1, MAX_MESSAGE_LENGTH)
  message?: string;
}

export class SendMessageDto {
  @ApiProperty({ example: 'Saturday morning is great. What time?', maxLength: 500 })
  @Transform(clean)
  @IsString()
  @Length(1, MAX_MESSAGE_LENGTH, {
    message: `Messages must be 1 to ${MAX_MESSAGE_LENGTH} characters.`,
  })
  body!: string;
}

export class QueryMessagesDto {
  @ApiPropertyOptional({ example: 50, minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Older page: messages created before this time' })
  @IsOptional()
  @IsISO8601()
  before?: string;

  @ApiPropertyOptional({ description: 'Polling fallback: messages created after this time' })
  @IsOptional()
  @IsISO8601()
  after?: string;
}

export class QueryContactsDto {
  @ApiPropertyOptional({ example: 'Maria' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class PersonDto {
  @ApiProperty({ example: 3 })
  id!: number;

  @ApiProperty({ example: 'Rica Santos' })
  name!: string;

  @ApiProperty({ enum: Role })
  role!: Role;

  @ApiPropertyOptional({ type: String, nullable: true })
  photoUrl!: string | null;
}

export class MessageResponseDto {
  @ApiProperty({ example: 41 })
  id!: number;

  @ApiProperty({ example: 7 })
  conversationId!: number;

  @ApiProperty({ example: 3 })
  senderId!: number;

  @ApiProperty({ example: 'Hello! Yes, it is.' })
  body!: string;

  @ApiProperty({ example: false })
  read!: boolean;

  @ApiProperty()
  createdAt!: Date;
}

export class ConversationResponseDto {
  @ApiProperty({ example: 7 })
  id!: number;

  @ApiProperty({ type: PersonDto, description: 'The other participant' })
  other!: PersonDto;

  @ApiProperty({ example: 'Viewing request' })
  topic!: string;

  @ApiPropertyOptional({ nullable: true })
  property!: { id: number; title: string; slug: string } | null;

  @ApiPropertyOptional({ type: MessageResponseDto, nullable: true })
  lastMessage!: MessageResponseDto | null;

  @ApiProperty({ example: 1 })
  unread!: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  lastMessageAt!: Date | null;
}
