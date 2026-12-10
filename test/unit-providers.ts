import { ActivityService } from '../src/activity/activity.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { RealtimeService } from '../src/notifications/realtime.service';
import { CloudinaryService } from '../src/storage/cloudinary.service';
import { VerificationService } from '../src/verification/verification.service';

/**
 * Mocks for the cross-cutting services added in the revision (notifications,
 * activity log, verification, storage). Unit specs spread these into their
 * providers so a service under test can be built without the real ones.
 */
export function unitProviders(): Array<{ provide: unknown; useValue: unknown }> {
  return [
    {
      provide: NotificationsService,
      useValue: {
        notifyUser: jest.fn().mockResolvedValue(undefined),
        notifyUsers: jest.fn().mockResolvedValue(undefined),
        notifyRole: jest.fn().mockResolvedValue(undefined),
      },
    },
    { provide: RealtimeService, useValue: { emit: jest.fn() } },
    { provide: ActivityService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
    {
      provide: VerificationService,
      useValue: {
        validateAgentFiles: jest.fn().mockReturnValue([]),
        validateBuyerFile: jest.fn(),
        uploadDocuments: jest.fn().mockResolvedValue([]),
        discardDocuments: jest.fn().mockResolvedValue(undefined),
        saveAgentCredential: jest.fn().mockResolvedValue([]),
        saveBuyerCheck: jest.fn().mockResolvedValue(null),
        announceAgentApplication: jest.fn().mockResolvedValue(undefined),
        announceBuyerCheck: jest.fn().mockResolvedValue(undefined),
        isBuyerVerified: jest.fn().mockResolvedValue(true),
      },
    },
    {
      provide: CloudinaryService,
      useValue: {
        uploadPublicImage: jest.fn().mockResolvedValue({ imageUrl: 'https://x/y.jpg', publicId: 'y' }),
        uploadPrivateDocument: jest.fn().mockResolvedValue({ imageUrl: '', publicId: 'p' }),
        deleteImage: jest.fn().mockResolvedValue(undefined),
      },
    },
  ];
}
