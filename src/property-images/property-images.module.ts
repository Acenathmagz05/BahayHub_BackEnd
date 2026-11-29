import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Property } from '../properties/entities/property.entity';
import { StorageModule } from '../storage';
import { PropertyImage } from './entities/property-image.entity';
import { PropertyImagesController } from './property-images.controller';
import { PropertyImagesService } from './property-images.service';

@Module({
  imports: [TypeOrmModule.forFeature([PropertyImage, Property]), StorageModule],
  controllers: [PropertyImagesController],
  providers: [PropertyImagesService],
  exports: [PropertyImagesService, TypeOrmModule],
})
export class PropertyImagesModule {}
