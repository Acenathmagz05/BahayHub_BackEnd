import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentStatusesController } from './appointment-statuses.controller';
import { AppointmentStatusesService } from './appointment-statuses.service';
import { AppointmentStatus } from './entities/appointment-status.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AppointmentStatus])],
  controllers: [AppointmentStatusesController],
  providers: [AppointmentStatusesService],
  exports: [AppointmentStatusesService],
})
export class AppointmentStatusesModule {}
