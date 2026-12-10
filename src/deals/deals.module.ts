import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { DealsController } from './deals.controller';
import { DealsService } from './deals.service';
import { PaymentRecord } from './entities/payment-record.entity';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentRecord, User])],
  controllers: [DealsController],
  providers: [DealsService],
})
export class DealsModule {}
