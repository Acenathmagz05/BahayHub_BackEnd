export const APPOINTMENT_STATUS_IDS = {
  pending: 1,
  confirmed: 2,
  cancelled: 3,
  completed: 4,
} as const;

export type AppointmentStatusName = keyof typeof APPOINTMENT_STATUS_IDS;
