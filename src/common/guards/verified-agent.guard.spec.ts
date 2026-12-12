import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { DataSource } from 'typeorm';
import { AppointmentsController } from '../../appointments/appointments.controller';
import { AuthController } from '../../auth/auth.controller';
import { DealsController } from '../../deals/deals.controller';
import { InquiriesController } from '../../inquiries/inquiries.controller';
import { MessagesController } from '../../messages/messages.controller';
import { NotificationsController } from '../../notifications/notifications.controller';
import { OffersController } from '../../offers/offers.controller';
import { PropertiesController } from '../../properties/properties.controller';
import { PropertyImagesController } from '../../property-images/property-images.controller';
import { ReservationsController } from '../../reservations/reservations.controller';
import { UsersController } from '../../users/users.controller';
import { VerificationController } from '../../verification/verification.controller';
import { ErrorCode } from '../enums/error-code.enum';
import { Role } from '../enums/role.enum';
import { UserStatus } from '../enums/user-status.enum';
import { RequestUser } from '../interfaces/request-user.interface';
import { VerifiedAgentGuard } from './verified-agent.guard';

function makeContext(user?: RequestUser): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

function getGuards(target: object): unknown[] {
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[]) ?? [];
}

function getMethodGuards(
  controller: { prototype: object },
  methodName: string,
): unknown[] {
  const descriptor = Object.getOwnPropertyDescriptor(
    controller.prototype,
    methodName,
  );
  return descriptor?.value ? getGuards(descriptor.value as object) : [];
}

describe('VerifiedAgentGuard', () => {
  let guard: VerifiedAgentGuard;
  let findOneMock: jest.Mock;
  let dataSource: DataSource;

  beforeEach(() => {
    findOneMock = jest.fn();
    dataSource = {
      getRepository: jest.fn().mockReturnValue({
        findOne: findOneMock,
      }),
    } as unknown as DataSource;
    guard = new VerifiedAgentGuard(dataSource);
  });

  it('allows unauthenticated requests through without querying DB', async () => {
    await expect(guard.canActivate(makeContext(undefined))).resolves.toBe(true);
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it('allows CLIENT and ADMIN users through without querying DB', async () => {
    await expect(
      guard.canActivate(makeContext({ id: 1, role: Role.CLIENT })),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(makeContext({ id: 2, role: Role.ADMIN })),
    ).resolves.toBe(true);
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it('allows an ACTIVE agent through', async () => {
    findOneMock.mockResolvedValue({ id: 10, status: UserStatus.ACTIVE });

    await expect(
      guard.canActivate(makeContext({ id: 10, role: Role.AGENT })),
    ).resolves.toBe(true);
  });

  it('blocks a PENDING agent with 403 AGENT_NOT_VERIFIED', async () => {
    findOneMock.mockResolvedValue({ id: 11, status: UserStatus.PENDING });

    await expect(
      guard.canActivate(makeContext({ id: 11, role: Role.AGENT })),
    ).rejects.toThrow(ForbiddenException);

    try {
      await guard.canActivate(makeContext({ id: 11, role: Role.AGENT }));
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: ErrorCode.AGENT_NOT_VERIFIED,
      });
    }
  });

  it('blocks a SUSPENDED agent with 403 FORBIDDEN', async () => {
    findOneMock.mockResolvedValue({ id: 12, status: UserStatus.SUSPENDED });

    try {
      await guard.canActivate(makeContext({ id: 12, role: Role.AGENT }));
      fail('Expected ForbiddenException');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: ErrorCode.FORBIDDEN,
      });
    }
  });

  it('is attached to all required operational endpoints', () => {
    // Deals (payment-records)
    expect(getMethodGuards(DealsController, 'create')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(DealsController, 'update')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(DealsController, 'remove')).toContain(VerifiedAgentGuard);

    // Conversations / messages
    expect(getMethodGuards(MessagesController, 'contacts')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(MessagesController, 'start')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(MessagesController, 'send')).toContain(VerifiedAgentGuard);

    // Properties & property images
    expect(getMethodGuards(PropertiesController, 'create')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'update')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'submit')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'updateStatus')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'updateAmenities')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'remove')).toContain(VerifiedAgentGuard);
    expect(getGuards(PropertyImagesController)).toContain(VerifiedAgentGuard);

    // Offers, appointments, reservations, inquiries
    expect(getMethodGuards(OffersController, 'update')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(AppointmentsController, 'update')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(ReservationsController, 'update')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(InquiriesController, 'createMessage')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(InquiriesController, 'updateStatus')).toContain(VerifiedAgentGuard);
    expect(getMethodGuards(InquiriesController, 'route')).toContain(VerifiedAgentGuard);
  });

  it('is NOT attached to read/account routes required by pending agents', () => {
    expect(getGuards(AuthController)).not.toContain(VerifiedAgentGuard);
    expect(getGuards(UsersController)).not.toContain(VerifiedAgentGuard);
    expect(getGuards(VerificationController)).not.toContain(VerifiedAgentGuard);
    expect(getGuards(NotificationsController)).not.toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'findAll')).not.toContain(VerifiedAgentGuard);
    expect(getMethodGuards(PropertiesController, 'findOne')).not.toContain(VerifiedAgentGuard);
  });
});
