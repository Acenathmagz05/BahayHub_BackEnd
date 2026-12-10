import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Address } from '../properties/entities/address.entity';
import { DevelopmentsController } from './developments.controller';
import { DevelopmentsService } from './developments.service';
import { Development } from './entities/development.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Development, Address])],
  controllers: [DevelopmentsController],
  providers: [DevelopmentsService],
  exports: [DevelopmentsService],
})
export class DevelopmentsModule {}
