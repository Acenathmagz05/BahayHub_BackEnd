import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryService } from './cloudinary.service';

describe('CloudinaryService', () => {
  let service: CloudinaryService;
  let uploadStreamSpy: jest.SpyInstance;
  let privateDownloadUrlSpy: jest.SpyInstance;
  let destroySpy: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(cloudinary, 'config').mockImplementation(() => ({}) as never);

    const configService = {
      getOrThrow: jest.fn((key: string) => `mock-${key}`),
    } as unknown as ConfigService;

    service = new CloudinaryService(configService);

    uploadStreamSpy = jest
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation(((
        options: Record<string, unknown>,
        callback: (err: unknown, result?: { public_id: string; secure_url: string }) => void,
      ) => {
        return {
          end: () => {
            callback(null, {
              public_id: String(options.public_id),
              secure_url: '',
            });
          },
        };
      }) as never);

    privateDownloadUrlSpy = jest
      .spyOn(cloudinary.utils, 'private_download_url')
      .mockReturnValue('https://api.cloudinary.com/v1_1/mock/download?sig=1');

    destroySpy = jest
      .spyOn(cloudinary.uploader, 'destroy')
      .mockResolvedValue({ result: 'ok' } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uploads application/pdf private documents with resource_type: raw and .pdf suffix', async () => {
    const result = await service.uploadPrivateDocument(
      Buffer.from('%PDF-1.7'),
      'agents/1',
      'application/pdf',
    );

    expect(result.publicId).toMatch(/^bahayhub\/private\/agents\/1\/.+\.pdf$/);
    expect(uploadStreamSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        resource_type: 'raw',
        type: 'authenticated',
        overwrite: false,
      }),
      expect.any(Function),
    );
    const passedOptions = uploadStreamSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(passedOptions.format).toBeUndefined();
  });

  it('uploads image private documents with resource_type: image and matching format', async () => {
    const result = await service.uploadPrivateDocument(
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      'agents/1',
      'image/png',
    );

    expect(result.publicId).toMatch(/^bahayhub\/private\/agents\/1\/[^.]+$/);
    expect(uploadStreamSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        resource_type: 'image',
        type: 'authenticated',
        format: 'png',
        overwrite: false,
      }),
      expect.any(Function),
    );
  });

  it('signs PDF download URLs with resource_type: raw and image URLs with resource_type: image', () => {
    service.getPrivateDocumentUrl(
      'bahayhub/private/agents/1/doc.pdf',
      'application/pdf',
      300,
    );
    expect(privateDownloadUrlSpy).toHaveBeenCalledWith(
      'bahayhub/private/agents/1/doc.pdf',
      '',
      expect.objectContaining({
        resource_type: 'raw',
        type: 'authenticated',
      }),
    );

    service.getPrivateDocumentUrl(
      'bahayhub/private/agents/1/id-card',
      'image/jpeg',
      300,
    );
    expect(privateDownloadUrlSpy).toHaveBeenCalledWith(
      'bahayhub/private/agents/1/id-card',
      'jpg',
      expect.objectContaining({
        resource_type: 'image',
        type: 'authenticated',
      }),
    );
  });

  it('deletes private PDFs with resource_type: raw and private images with resource_type: image', async () => {
    await service.deletePrivateDocument(
      'bahayhub/private/agents/1/doc.pdf',
      'application/pdf',
    );
    expect(destroySpy).toHaveBeenCalledWith('bahayhub/private/agents/1/doc.pdf', {
      resource_type: 'raw',
      type: 'authenticated',
    });

    await service.deletePrivateDocument(
      'bahayhub/private/agents/1/photo',
      'image/jpeg',
    );
    expect(destroySpy).toHaveBeenCalledWith('bahayhub/private/agents/1/photo', {
      resource_type: 'image',
      type: 'authenticated',
    });
  });
});
