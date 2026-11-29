import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Property } from '../properties/entities/property.entity';
import { User } from '../users/entities/user.entity';
import { InquiryMessage } from './entities/inquiry-message.entity';
import { Inquiry } from './entities/inquiry.entity';
import { InquiriesController } from './inquiries.controller';
import { InquiriesService } from './inquiries.service';

@Module({
  imports: [TypeOrmModule.forFeature([Inquiry, InquiryMessage, Property, User])],
  controllers: [InquiriesController],
  providers: [InquiriesService],
  exports: [InquiriesService, TypeOrmModule],
})
export class InquiriesModule {}
