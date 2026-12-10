import { ApiProperty } from '@nestjs/swagger';

export class UsersByRoleDto {
  @ApiProperty({ example: 1 })
  admin!: number;

  @ApiProperty({ example: 3 })
  agent!: number;

  @ApiProperty({ example: 5 })
  client!: number;
}

export class UsersByStatusDto {
  @ApiProperty({ example: 8 })
  active!: number;

  @ApiProperty({ example: 1, description: 'Agent applications waiting for approval' })
  pending!: number;

  @ApiProperty({ example: 1 })
  inactive!: number;

  @ApiProperty({ example: 0 })
  suspended!: number;
}

export class UsersStatsDto {
  @ApiProperty({ example: 9 })
  total!: number;

  @ApiProperty({ type: UsersByRoleDto })
  byRole!: UsersByRoleDto;

  @ApiProperty({ type: UsersByStatusDto })
  byStatus!: UsersByStatusDto;
}

export class PropertiesByStatusDto {
  @ApiProperty({ example: 15 })
  available!: number;

  @ApiProperty({ example: 2 })
  reserved!: number;

  @ApiProperty({ example: 2 })
  sold!: number;

  @ApiProperty({ example: 1 })
  rented!: number;
}

export class PropertiesStatsDto {
  @ApiProperty({ example: 20 })
  total!: number;

  @ApiProperty({ type: PropertiesByStatusDto })
  byStatus!: PropertiesByStatusDto;
}

export class InquiriesByStatusDto {
  @ApiProperty({ example: 4 })
  new!: number;

  @ApiProperty({ example: 2 })
  read!: number;

  @ApiProperty({ example: 3 })
  replied!: number;

  @ApiProperty({ example: 1 })
  closed!: number;
}

export class InquiriesStatsDto {
  @ApiProperty({ example: 10 })
  total!: number;

  @ApiProperty({ type: InquiriesByStatusDto })
  byStatus!: InquiriesByStatusDto;
}

export class AppointmentsByStatusDto {
  @ApiProperty({ example: 3 })
  pending!: number;

  @ApiProperty({ example: 4 })
  confirmed!: number;

  @ApiProperty({ example: 1 })
  cancelled!: number;

  @ApiProperty({ example: 2 })
  completed!: number;
}

export class AppointmentsStatsDto {
  @ApiProperty({ example: 10 })
  total!: number;

  @ApiProperty({ type: AppointmentsByStatusDto })
  byStatus!: AppointmentsByStatusDto;
}

export class ReservationsByStatusDto {
  @ApiProperty({ example: 2 })
  pending!: number;

  @ApiProperty({ example: 2 })
  confirmed!: number;

  @ApiProperty({ example: 1 })
  declined!: number;

  @ApiProperty({ example: 1 })
  cancelled!: number;

  @ApiProperty({ example: 1 })
  expired!: number;
}

export class ReservationsStatsDto {
  @ApiProperty({ example: 6 })
  total!: number;

  @ApiProperty({ type: ReservationsByStatusDto })
  byStatus!: ReservationsByStatusDto;
}

export class AdminStatsResponseDto {
  @ApiProperty({ type: UsersStatsDto })
  users!: UsersStatsDto;

  @ApiProperty({ type: PropertiesStatsDto })
  properties!: PropertiesStatsDto;

  @ApiProperty({ type: InquiriesStatsDto })
  inquiries!: InquiriesStatsDto;

  @ApiProperty({ type: AppointmentsStatsDto })
  appointments!: AppointmentsStatsDto;

  @ApiProperty({ type: ReservationsStatsDto })
  reservations!: ReservationsStatsDto;
}
