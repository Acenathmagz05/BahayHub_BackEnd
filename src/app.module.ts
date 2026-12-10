import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityModule } from './activity/activity.module';
import { AdminModule } from './admin/admin.module';
import { AgentsModule } from './agents/agents.module';
import { AmenitiesModule } from './amenities/amenities.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AppointmentStatusesModule } from './appointment-statuses/appointment-statuses.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { AuthModule } from './auth/auth.module';
import { DealsModule } from './deals/deals.module';
import { DevelopmentsModule } from './developments/developments.module';
import { FavoritesModule } from './favorites/favorites.module';
import { HealthModule } from './health/health.module';
import { InquiriesModule } from './inquiries/inquiries.module';
import { MessagesModule } from './messages/messages.module';
import { MetaModule } from './meta/meta.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OffersModule } from './offers/offers.module';
import { PropertiesModule } from './properties/properties.module';
import { PropertyImagesModule } from './property-images/property-images.module';
import { PropertyTypesModule } from './property-types/property-types.module';
import { ReservationsModule } from './reservations/reservations.module';
import { ReviewsModule } from './reviews/reviews.module';
import { RolesModule } from './roles/roles.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';
import { VerificationModule } from './verification/verification.module';
import {
  createValidationPipe,
  GlobalExceptionFilter,
  JwtAuthGuard,
  ResponseInterceptor,
  RolesGuard,
} from './common';
import { validateEnv } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get<string>('NODE_ENV', 'development');
        return {
          type: 'postgres',
          url: configService.getOrThrow<string>('DATABASE_URL'),
          ssl: nodeEnv === 'production' ? { rejectUnauthorized: false } : false,
          synchronize: false,
          autoLoadEntities: true,
        };
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    ActivityModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    VerificationModule,
    RolesModule,
    UsersModule,
    PropertyTypesModule,
    AmenitiesModule,
    AppointmentStatusesModule,
    AppointmentsModule,
    MetaModule,
    StorageModule,
    PropertiesModule,
    PropertyImagesModule,
    FavoritesModule,
    InquiriesModule,
    ReservationsModule,
    DevelopmentsModule,
    AgentsModule,
    ReviewsModule,
    MessagesModule,
    OffersModule,
    DealsModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_PIPE,
      useFactory: createValidationPipe,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
