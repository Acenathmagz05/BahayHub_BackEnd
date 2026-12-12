import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { PropertyType } from './entities/property-type.entity';
import { PropertyTypesService } from './property-types.service';

function makeQueryFailedError(code: string): QueryFailedError {
  return new QueryFailedError('QUERY', [], { code } as unknown as Error);
}

describe('PropertyTypesService', () => {
  let service: PropertyTypesService;
  let findMock: jest.Mock;
  let findOneByMock: jest.Mock;
  let createMock: jest.Mock;
  let saveMock: jest.Mock;
  let deleteMock: jest.Mock;

  beforeEach(async () => {
    findMock = jest.fn();
    findOneByMock = jest.fn();
    createMock = jest.fn((data: Partial<PropertyType>) => ({ ...data }));
    saveMock = jest.fn();
    deleteMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PropertyTypesService,
        {
          provide: getRepositoryToken(PropertyType),
          useValue: {
            find: findMock,
            findOneBy: findOneByMock,
            create: createMock,
            save: saveMock,
            delete: deleteMock,
          },
        },
      ],
    }).compile();

    service = module.get<PropertyTypesService>(PropertyTypesService);
  });

  it('should return all property types ordered by id ASC', async () => {
    findMock.mockResolvedValue([
      { id: 1, name: 'House and Lot', key: 'house-and-lot' },
      { id: 2, name: 'Condominium', key: 'condominium' },
    ]);

    const result = await service.findAll();

    expect(findMock).toHaveBeenCalledWith({
      select: { id: true, name: true, key: true },
      order: { id: 'ASC' },
    });
    expect(result).toEqual([
      { id: 1, name: 'House and Lot', key: 'house-and-lot' },
      { id: 2, name: 'Condominium', key: 'condominium' },
    ]);
  });

  it('should create a property type', async () => {
    saveMock.mockResolvedValue({ id: 1, name: 'Townhouse', key: 'townhouse' });

    const result = await service.create({ name: 'Townhouse' });

    expect(createMock).toHaveBeenCalledWith({
      name: 'Townhouse',
      key: 'townhouse',
    });
    expect(result).toEqual({ id: 1, name: 'Townhouse', key: 'townhouse' });
  });

  it('should throw ConflictException on duplicate name during create', async () => {
    saveMock.mockRejectedValue(makeQueryFailedError('23505'));

    await expect(service.create({ name: 'Townhouse' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('should update a property type', async () => {
    findOneByMock.mockResolvedValue({
      id: 1,
      name: 'Townhouse',
      key: 'townhouse',
    });
    saveMock.mockResolvedValue({ id: 1, name: 'Apartment', key: 'apartment' });

    const result = await service.update(1, { name: 'Apartment' });

    expect(findOneByMock).toHaveBeenCalledWith({ id: 1 });
    expect(result).toEqual({ id: 1, name: 'Apartment', key: 'apartment' });
  });

  it('should throw NotFoundException when updating missing property type', async () => {
    findOneByMock.mockResolvedValue(null);

    await expect(service.update(999, { name: 'Apartment' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should throw ConflictException on duplicate name during update', async () => {
    findOneByMock.mockResolvedValue({ id: 1, name: 'Townhouse' });
    saveMock.mockRejectedValue(makeQueryFailedError('23505'));

    await expect(service.update(1, { name: 'Condominium' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('should delete a property type', async () => {
    deleteMock.mockResolvedValue({ affected: 1 });

    await expect(service.remove(1)).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledWith({ id: 1 });
  });

  it('should throw NotFoundException when deleting missing property type', async () => {
    deleteMock.mockResolvedValue({ affected: 0 });

    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });

  it('should throw ConflictException when deleting property type in use (23503)', async () => {
    deleteMock.mockRejectedValue(makeQueryFailedError('23503'));

    await expect(service.remove(1)).rejects.toThrow(ConflictException);
  });

  it('should throw ConflictException when deleting property type in use (23001)', async () => {
    deleteMock.mockRejectedValue(makeQueryFailedError('23001'));

    await expect(service.remove(1)).rejects.toThrow(ConflictException);
  });
});
