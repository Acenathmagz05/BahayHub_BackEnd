import { DataSource, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { Role } from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { CloudinaryService } from '../storage/cloudinary.service';
import { User } from '../users/entities/user.entity';
import { AgentCredential } from './entities/agent-credential.entity';
import { AgentDocument } from './entities/agent-document.entity';
import { BuyerIdCheck } from './entities/buyer-id-check.entity';
import { VerificationService } from './verification.service';

describe('VerificationService orphan cleanup & private PDF deletion', () => {
  let service: VerificationService;
  let cloudinaryMock: {
    uploadPrivateDocument: jest.Mock;
    getPrivateDocumentUrl: jest.Mock;
    deletePrivateDocument: jest.Mock;
  };
  let dataSourceMock: { transaction: jest.Mock };
  let credentialsRepoMock: { findOneBy: jest.Mock };

  beforeEach(() => {
    cloudinaryMock = {
      uploadPrivateDocument: jest.fn(),
      getPrivateDocumentUrl: jest.fn(),
      deletePrivateDocument: jest.fn().mockResolvedValue(undefined),
    };
    dataSourceMock = {
      transaction: jest.fn(),
    };
    credentialsRepoMock = {
      findOneBy: jest.fn().mockResolvedValue(null),
    };

    service = new VerificationService(
      credentialsRepoMock as unknown as Repository<AgentCredential>,
      {} as Repository<AgentDocument>,
      {} as Repository<BuyerIdCheck>,
      {} as Repository<User>,
      cloudinaryMock as unknown as CloudinaryService,
      { notifyRole: jest.fn(), notifyUser: jest.fn() } as unknown as NotificationsService,
      { log: jest.fn() } as unknown as ActivityService,
      dataSourceMock as unknown as DataSource,
    );
  });

  it('deletes all uploaded Cloudinary assets with matching mimeType when submitAgentApplication transaction fails', async () => {
    const pdfFile = {
      originalname: 'license.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('%PDF-1.7 sample'),
    } as Express.Multer.File;
    const pngFile = {
      originalname: 'id.png',
      mimetype: 'image/png',
      size: 2048,
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    } as Express.Multer.File;

    let counter = 0;
    cloudinaryMock.uploadPrivateDocument.mockImplementation(
      (_buf: Buffer, _folder: string, mime: string) => {
        counter += 1;
        return Promise.resolve({
          imageUrl: '',
          publicId:
            mime === 'application/pdf'
              ? `bahayhub/private/agents/5/doc-${counter}.pdf`
              : `bahayhub/private/agents/5/doc-${counter}`,
        });
      },
    );

    dataSourceMock.transaction.mockRejectedValue(new Error('DB write failed'));

    await expect(
      service.submitAgentApplication(
        { id: 5, role: Role.AGENT },
        {
          prcLicenseNo: '0012345',
          licenseType: 'Real Estate Broker',
          expiryDate: '2028-12-31',
          yearsExperience: '3',
          areasServed: 'Butuan City',
          tin: '123-456-789',
        },
        {
          license: [pdfFile],
          gov_id: [pngFile],
          resume: [pdfFile],
          nbi: [pngFile],
          photo: [pngFile],
          ptr: [pdfFile],
        },
      ),
    ).rejects.toThrow('DB write failed');

    expect(cloudinaryMock.deletePrivateDocument).toHaveBeenCalledTimes(6);
    expect(cloudinaryMock.deletePrivateDocument).toHaveBeenCalledWith(
      'bahayhub/private/agents/5/doc-1.pdf',
      'application/pdf',
    );
    expect(cloudinaryMock.deletePrivateDocument).toHaveBeenCalledWith(
      'bahayhub/private/agents/5/doc-2',
      'image/png',
    );
  });

  it('cleans up already-uploaded files if a later upload in uploadDocuments fails', async () => {
    const pdfFile = {
      originalname: 'license.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('%PDF-1.7'),
    } as Express.Multer.File;
    const jpgFile = {
      originalname: 'id.jpg',
      mimetype: 'image/jpeg',
      size: 1024,
      buffer: Buffer.from([0xff, 0xd8, 0xff]),
    } as Express.Multer.File;

    cloudinaryMock.uploadPrivateDocument
      .mockResolvedValueOnce({
        imageUrl: '',
        publicId: 'bahayhub/private/agents/pending/first.pdf',
      })
      .mockRejectedValueOnce(new Error('Cloudinary timeout'));

    await expect(
      service.uploadDocuments(
        [
          { kind: 'license', file: pdfFile, mime: 'application/pdf' },
          { kind: 'gov_id', file: jpgFile, mime: 'image/jpeg' },
        ],
        'agents/pending',
      ),
    ).rejects.toThrow('Cloudinary timeout');

    expect(cloudinaryMock.deletePrivateDocument).toHaveBeenCalledTimes(1);
    expect(cloudinaryMock.deletePrivateDocument).toHaveBeenCalledWith(
      'bahayhub/private/agents/pending/first.pdf',
      'application/pdf',
    );
  });
});
