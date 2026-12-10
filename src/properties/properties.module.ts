import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Amenity } from '../amenities/entities/amenity.entity';
import { Development } from '../developments/entities/development.entity';
import { Favorite } from '../favorites/entities/favorite.entity';
import { PropertyType } from '../property-types/entities/property-type.entity';
import { User } from '../users/entities/user.entity';
import { Address } from './entities/address.entity';
import { Property } from './entities/property.entity';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Property,
      Address,
      PropertyType,
      Amenity,
      User,
      Favorite,
      Development,
    ]),
  ],
  controllers: [PropertiesController],
  providers: [PropertiesService],
  exports: [PropertiesService, TypeOrmModule],
})
export class PropertiesModule {}
