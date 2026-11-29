import { Injectable } from '@nestjs/common';
import { BUTUAN_BARANGAYS } from './butuan-barangays';

@Injectable()
export class MetaService {
  getBarangays(): string[] {
    return [...BUTUAN_BARANGAYS];
  }
}
