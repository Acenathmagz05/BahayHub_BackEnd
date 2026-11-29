import { validate } from 'class-validator';
import {
  BUTUAN_BARANGAYS,
  IsButuanBarangay,
  isValidButuanBarangay,
} from './butuan-barangays';
import { MetaService } from './meta.service';

class TestBarangayDto {
  @IsButuanBarangay()
  barangay!: string;
}

describe('MetaService & Butuan barangays', () => {
  let service: MetaService;

  beforeEach(() => {
    service = new MetaService();
  });

  it('should return all 86 official Butuan City barangays', () => {
    const result = service.getBarangays();

    expect(result).toHaveLength(86);
    expect(new Set(result).size).toBe(86);
    expect(result).toEqual(BUTUAN_BARANGAYS);
    expect(result[0]).toBe('Agao Pob.');
    expect(result[result.length - 1]).toBe('Villa Kananga');
  });

  it('should validate official barangay names with isValidButuanBarangay', () => {
    expect(isValidButuanBarangay('Libertad')).toBe(true);
    expect(isValidButuanBarangay('Agusan Pequeño')).toBe(true);
    expect(isValidButuanBarangay('Santo Niño')).toBe(true);
    expect(isValidButuanBarangay('Not A Barangay')).toBe(false);
    expect(isValidButuanBarangay(123)).toBe(false);
  });

  it('should validate DTOs with @IsButuanBarangay', async () => {
    const validDto = new TestBarangayDto();
    validDto.barangay = 'Ampayon';
    expect(await validate(validDto)).toHaveLength(0);

    const invalidDto = new TestBarangayDto();
    invalidDto.barangay = 'Invalid Barangay';
    const errors = await validate(invalidDto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('barangay');
  });
});
