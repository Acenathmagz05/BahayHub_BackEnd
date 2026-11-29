import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Role as RoleName } from '../common';
import { Role } from './entities/role.entity';
import { RolesService } from './roles.service';

describe('RolesService', () => {
  let service: RolesService;
  let findMock: jest.Mock;

  beforeEach(async () => {
    findMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        {
          provide: getRepositoryToken(Role),
          useValue: {
            find: findMock,
          },
        },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
  });

  it('should return all roles in ascending id order', async () => {
    const roles: Role[] = [
      { id: 1, name: RoleName.ADMIN, description: 'Administrator' },
      { id: 2, name: RoleName.AGENT, description: 'Real estate agent' },
      { id: 3, name: RoleName.CLIENT, description: 'Client user' },
    ];
    findMock.mockResolvedValue(roles);

    const result = await service.findAll();

    expect(findMock).toHaveBeenCalledWith({
      select: { id: true, name: true, description: true },
      order: { id: 'ASC' },
    });
    expect(result).toEqual([
      { id: 1, name: RoleName.ADMIN, description: 'Administrator' },
      { id: 2, name: RoleName.AGENT, description: 'Real estate agent' },
      { id: 3, name: RoleName.CLIENT, description: 'Client user' },
    ]);
  });

  it('should return an empty array when no roles exist', async () => {
    findMock.mockResolvedValue([]);

    const result = await service.findAll();

    expect(result).toEqual([]);
  });
});
