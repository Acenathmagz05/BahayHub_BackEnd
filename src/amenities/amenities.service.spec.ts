import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { AmenitiesService } from './amenities.service';
import { Amenity } from './entities/amenity.entity';

function makeQueryFailedError(code: string): QueryFailedError {
  return new QueryFailedError('QUERY', [], { code } as unknown as Error);
}

describe('AmenitiesService', () => {
  let service: AmenitiesService;
  let findMock: jest.Mock;
  let findOneByMock: jest.Mock;
  let createMock: jest.Mock;
  let saveMock: jest.Mock;
  let deleteMock: jest.Mock;
  let queryMock: jest.Mock;

  beforeEach(async () => {
    findMock = jest.fn();
    findOneByMock = jest.fn();
    createMock = jest.fn((data: Partial<Amenity>) => ({ ...data }));
    saveMock = jest.fn();
    deleteMock = jest.fn();
    queryMock = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AmenitiesService,
        {
          provide: getRepositoryToken(Amenity),
          useValue: {
            find: findMock,
            findOneBy: findOneByMock,
            create: createMock,
            save: saveMock,
            delete: deleteMock,
            query: queryMock,
          },
        },
      ],
    }).compile();

    service = module.get<AmenitiesService>(AmenitiesService);
  });

  it('should return all amenities ordered by id ASC', async () => {
    findMock.mockResolvedValue([
      { id: 1, name: 'Parking', icon: 'car' },
      { id: 2, name: 'Swimming Pool', icon: null },
    ]);

    const result = await service.findAll();

    expect(findMock).toHaveBeenCalledWith({
      select: { id: true, name: true, icon: true },
      order: { id: 'ASC' },
    });
    expect(result).toEqual([
      { id: 1, name: 'Parking', icon: 'car' },
      { id: 2, name: 'Swimming Pool', icon: null },
    ]);
  });

  it('should create an amenity with nullable icon', async () => {
    saveMock.mockResolvedValue({ id: 1, name: 'Garden', icon: null });

    const result = await service.create({ name: 'Garden' });

    expect(createMock).toHaveBeenCalledWith({ name: 'Garden', icon: null });
    expect(result).toEqual({ id: 1, name: 'Garden', icon: null });
  });

  it('should throw ConflictException on duplicate name during create', async () => {
    saveMock.mockRejectedValue(makeQueryFailedError('23505'));

    await expect(service.create({ name: 'Parking' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('should update an amenity', async () => {
    findOneByMock.mockResolvedValue({ id: 1, name: 'Parking', icon: null });
    saveMock.mockResolvedValue({ id: 1, name: 'Covered Parking', icon: 'car' });

    const result = await service.update(1, {
      name: 'Covered Parking',
      icon: 'car',
    });

    expect(findOneByMock).toHaveBeenCalledWith({ id: 1 });
    expect(result).toEqual({ id: 1, name: 'Covered Parking', icon: 'car' });
  });

  it('should throw NotFoundException when updating missing amenity', async () => {
    findOneByMock.mockResolvedValue(null);

    await expect(service.update(999, { name: 'Parking' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should throw ConflictException on duplicate name during update', async () => {
    findOneByMock.mockResolvedValue({ id: 1, name: 'Garden', icon: null });
    saveMock.mockRejectedValue(makeQueryFailedError('23505'));

    await expect(service.update(1, { name: 'Parking' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('should delete an unused amenity', async () => {
    queryMock.mockResolvedValue([]);
    deleteMock.mockResolvedValue({ affected: 1 });

    await expect(service.remove(1)).resolves.toBeUndefined();
    expect(queryMock).toHaveBeenCalledWith(
      'SELECT 1 FROM "property_amenities" WHERE "amenity_id" = $1 LIMIT 1',
      [1],
    );
    expect(deleteMock).toHaveBeenCalledWith({ id: 1 });
  });

  it('should throw ConflictException when amenity is referenced in property_amenities', async () => {
    queryMock.mockResolvedValue([{ '?column?': 1 }]);

    await expect(service.remove(1)).rejects.toThrow(ConflictException);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('should throw NotFoundException when deleting missing amenity', async () => {
    queryMock.mockResolvedValue([]);
    deleteMock.mockResolvedValue({ affected: 0 });

    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });

  it('should throw ConflictException on Postgres 23503 during delete', async () => {
    queryMock.mockResolvedValue([]);
    deleteMock.mockRejectedValue(makeQueryFailedError('23503'));

    await expect(service.remove(1)).rejects.toThrow(ConflictException);
  });
});
