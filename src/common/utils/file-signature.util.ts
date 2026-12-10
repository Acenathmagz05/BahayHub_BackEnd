import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ErrorCode } from '../enums/error-code.enum';

export type DocumentMime = 'image/jpeg' | 'image/png' | 'application/pdf';

export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;

/** Reads the first bytes of the file instead of trusting its name or header. */
export function detectDocumentMime(buffer: Buffer): DocumentMime | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}

/**
 * Agent and buyer documents: JPG, PNG or PDF up to 2 MB (front-end rule).
 * Returns the detected MIME type.
 */
export function assertValidDocument(
  file: Express.Multer.File | undefined,
  field: string,
): DocumentMime {
  if (!file || !file.buffer || file.size === 0) {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: 'Validation failed',
      details: [{ field, message: `${field} file is required` }],
    });
  }
  if (file.size > MAX_DOCUMENT_BYTES || file.buffer.length > MAX_DOCUMENT_BYTES) {
    throw new PayloadTooLargeException({
      code: ErrorCode.PAYLOAD_TOO_LARGE,
      message: `${field} must be 2 MB or smaller`,
      details: [{ field, message: 'The file must be 2 MB or smaller.' }],
    });
  }
  const mime = detectDocumentMime(file.buffer);
  if (!mime) {
    throw new UnsupportedMediaTypeException({
      code: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
      message: `${field} must be a JPG, PNG or PDF file`,
      details: [{ field, message: 'Use a JPG, PNG or PDF file.' }],
    });
  }
  return mime;
}
