import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppointmentStatusResponseDto } from './dto/appointment-status-response.dto';
import { AppointmentStatus } from './entities/appointment-status.entity';

@Injectable()
export class AppointmentStatusesService {
  constructor(
    @InjectRepository(AppointmentStatus)
    private readonly appointmentStatusesRepository: Repository<AppointmentStatus>,
  ) {}

  async findAll(): Promise<AppointmentStatusResponseDto[]> {
    const statuses = await this.appointmentStatusesRepository.find({
      select: {
        id: true,
        name: true,
        label: true,
        description: true,
        isFinal: true,
        sortOrder: true,
      },
      order: { sortOrder: 'ASC' },
    });

    return statuses.map((status) => ({
      id: status.id,
      name: status.name,
      label: status.label,
      description: status.description,
      isFinal: status.isFinal,
      sortOrder: status.sortOrder,
    }));
  }
}
