import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../storage/storage.module';
import { User } from '../users/entities/user.entity';
import { AgentCredential } from './entities/agent-credential.entity';
import { AgentDocument } from './entities/agent-document.entity';
import { BuyerIdCheck } from './entities/buyer-id-check.entity';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AgentCredential, AgentDocument, BuyerIdCheck, User]),
    StorageModule,
  ],
  controllers: [VerificationController],
  providers: [VerificationService],
  exports: [VerificationService, TypeOrmModule],
})
export class VerificationModule {}
