import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import {
  assertValidDocument,
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
  UserStatus,
} from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { CloudinaryService } from '../storage/cloudinary.service';
import { User } from '../users/entities/user.entity';
import { AgentApplicationDto } from './dto/agent-application.dto';
import { BuyerIdDto } from './dto/buyer-id.dto';
import { QueryVerificationDto } from './dto/query-verification.dto';
import {
  DocumentDecisionDto,
  ReviewDecisionDto,
} from './dto/review-decision.dto';
import {
  AgentCredentialResponseDto,
  AgentDocumentResponseDto,
  BuyerIdCheckResponseDto,
} from './dto/verification-response.dto';
import { AgentCredential } from './entities/agent-credential.entity';
import { AgentDocument } from './entities/agent-document.entity';
import { BuyerIdCheck } from './entities/buyer-id-check.entity';
import {
  AGENT_DOCUMENT_KIND_VALUES,
  AGENT_DOCUMENT_KINDS,
  AgentDocumentKind,
  DocumentStatus,
  ReviewStatus,
} from './verification.enums';

export type UploadedFileMap = Record<string, Express.Multer.File[] | undefined>;

export interface StoredDocument {
  kind: AgentDocumentKind | 'id_photo';
  publicId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Multipart field names accepted for agent documents and the buyer ID photo. */
export const AGENT_DOCUMENT_FIELDS = AGENT_DOCUMENT_KIND_VALUES.map((name) => ({
  name,
  maxCount: 1,
}));
export const BUYER_ID_FIELD = { name: 'idPhoto', maxCount: 1 };

const today = (): string => new Date().toISOString().slice(0, 10);

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @InjectRepository(AgentCredential)
    private readonly credentialsRepository: Repository<AgentCredential>,
    @InjectRepository(AgentDocument)
    private readonly documentsRepository: Repository<AgentDocument>,
    @InjectRepository(BuyerIdCheck)
    private readonly buyerChecksRepository: Repository<BuyerIdCheck>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly cloudinary: CloudinaryService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------- uploads

  /** Checks presence, size and file signature of every agent document. */
  validateAgentFiles(
    files: UploadedFileMap | undefined,
  ): Array<{ kind: AgentDocumentKind; file: Express.Multer.File; mime: string }> {
    const result: Array<{
      kind: AgentDocumentKind;
      file: Express.Multer.File;
      mime: string;
    }> = [];
    const missing: Array<{ field: string; message: string }> = [];

    for (const kind of AGENT_DOCUMENT_KIND_VALUES) {
      const file = files?.[kind]?.[0];
      if (!file) {
        if (AGENT_DOCUMENT_KINDS[kind].required) {
          missing.push({
            field: kind,
            message: `Upload your ${AGENT_DOCUMENT_KINDS[kind].label.toLowerCase()}.`,
          });
        }
        continue;
      }
      result.push({ kind, file, mime: assertValidDocument(file, kind) });
    }

    if (missing.length > 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: missing,
      });
    }
    return result;
  }

  validateBuyerFile(files: UploadedFileMap | undefined): {
    file: Express.Multer.File;
    mime: string;
  } {
    const file = files?.[BUYER_ID_FIELD.name]?.[0];
    return { file: file as Express.Multer.File, mime: assertValidDocument(file, 'idPhoto') };
  }

  async uploadDocuments(
    items: Array<{
      kind: AgentDocumentKind | 'id_photo';
      file: Express.Multer.File;
      mime: string;
    }>,
    folder: string,
  ): Promise<StoredDocument[]> {
    const stored: StoredDocument[] = [];
    try {
      for (const item of items) {
        const uploaded = await this.cloudinary.uploadPrivateDocument(
          item.file.buffer,
          folder,
          item.mime,
        );
        stored.push({
          kind: item.kind,
          publicId: uploaded.publicId,
          fileName: (item.file.originalname || item.kind).slice(0, 255),
          mimeType: item.mime,
          sizeBytes: item.file.size,
        });
      }
    } catch (error) {
      await this.discardDocuments(stored);
      throw error;
    }
    return stored;
  }

  async discardDocuments(
    stored: Array<{ publicId: string; mimeType?: string }>,
  ): Promise<void> {
    for (const item of stored) {
      await this.cloudinary.deletePrivateDocument(item.publicId, item.mimeType);
    }
  }

  // ------------------------------------------------------ agent applications

  /**
   * Inserts or replaces the agent's application inside the caller's
   * transaction. Returns the public ids of replaced files to delete after
   * the transaction commits.
   */
  async saveAgentCredential(
    manager: EntityManager,
    userId: number,
    dto: AgentApplicationDto,
    documents: StoredDocument[],
  ): Promise<Array<{ publicId: string; mimeType: string }>> {
    if (dto.expiryDate <= today()) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          { field: 'expiryDate', message: 'The expiry date must be in the future.' },
        ],
      });
    }

    const credentialRepo = manager.getRepository(AgentCredential);
    const documentRepo = manager.getRepository(AgentDocument);

    let credential = await credentialRepo.findOne({
      where: { userId },
      relations: { documents: true },
    });
    const replaced = (credential?.documents ?? []).map((doc) => ({
      publicId: doc.filePublicId,
      mimeType: doc.mimeType,
    }));

    if (!credential) {
      credential = credentialRepo.create({ userId });
    } else if (credential.documents?.length) {
      await documentRepo.delete({ credentialId: credential.id });
    }

    credential.prcLicenseNo = dto.prcLicenseNo;
    credential.licenseType = dto.licenseType;
    credential.expiryDate = dto.expiryDate;
    credential.yearsExperience = dto.yearsExperience;
    credential.areasServed = dto.areasServed;
    credential.supervisingBroker =
      dto.licenseType === 'Salesperson' ? (dto.supervisingBroker ?? null) : null;
    credential.tin = dto.tin;
    credential.status = ReviewStatus.PENDING_REVIEW;
    credential.rejectionReason = null;
    credential.reviewedBy = null;
    credential.reviewedAt = null;
    credential.consentAt = new Date();

    let saved: AgentCredential;
    try {
      saved = await credentialRepo.save(credential);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'This PRC license number is already registered.',
          details: [
            {
              field: 'prcLicenseNo',
              message: 'This PRC license number is already registered.',
            },
          ],
        });
      }
      throw error;
    }

    for (const doc of documents) {
      await documentRepo.save(
        documentRepo.create({
          credentialId: saved.id,
          kind: doc.kind as AgentDocumentKind,
          filePublicId: doc.publicId,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          status: DocumentStatus.PENDING,
        }),
      );
    }

    // A renewed or corrected application hides the verified label until review.
    await manager.update(User, { id: userId }, { verifiedAt: null });
    return replaced;
  }

  async announceAgentApplication(userId: number, fullName: string): Promise<void> {
    await this.notifications.notifyRole(Role.ADMIN, {
      type: 'prc',
      title: 'PRC submission',
      body: `${fullName} submitted a PRC license for review.`,
      link: `/admin?tab=verification&focus=${userId}`,
    });
    await this.activity.log(
      userId,
      'verification',
      'agent.application_submitted',
      `${fullName} submitted an agent application`,
      `/admin?tab=verification&focus=${userId}`,
    );
  }

  /** Resubmission from the agent's Verification tab. */
  async submitAgentApplication(
    currentUser: RequestUser,
    dto: AgentApplicationDto,
    files: UploadedFileMap | undefined,
  ): Promise<AgentCredentialResponseDto> {
    const existing = await this.credentialsRepository.findOneBy({
      userId: currentUser.id,
    });
    if (
      existing &&
      existing.status === ReviewStatus.VERIFIED &&
      existing.expiryDate > this.addDays(today(), 60)
    ) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message:
          'Your license is verified. You can renew it within 60 days of its expiry date.',
      });
    }

    const items = this.validateAgentFiles(files);
    const stored = await this.uploadDocuments(items, `agents/${currentUser.id}`);

    let replaced: Array<{ publicId: string; mimeType: string }>;
    try {
      replaced = await this.dataSource.transaction((manager) =>
        this.saveAgentCredential(manager, currentUser.id, dto, stored),
      );
    } catch (error) {
      await this.discardDocuments(stored);
      throw error;
    }
    await this.discardDocuments(replaced);

    const user = await this.findUserOrFail(currentUser.id);
    await this.announceAgentApplication(user.id, this.fullName(user));
    return this.getAgentCredential(currentUser.id, true);
  }

  async getAgentCredential(
    userId: number,
    withLinks: boolean,
  ): Promise<AgentCredentialResponseDto> {
    const credential = await this.credentialsRepository.findOne({
      where: { userId },
      relations: { documents: true, user: true },
    });
    if (!credential) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No agent application found',
      });
    }
    return this.toCredentialDto(credential, withLinks);
  }

  async listAgentCredentials(
    query: QueryVerificationDto,
  ): Promise<PaginatedResult<AgentCredentialResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.credentialsRepository
      .createQueryBuilder('credential')
      .innerJoinAndSelect('credential.user', 'user')
      .leftJoinAndSelect('credential.documents', 'documents')
      .orderBy('credential.updatedAt', 'DESC')
      .addOrderBy('credential.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status !== undefined) {
      qb.andWhere('credential.status = :status', { status: query.status });
    }
    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => this.toCredentialDto(item, false)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async reviewAgent(
    admin: RequestUser,
    userId: number,
    dto: ReviewDecisionDto,
  ): Promise<AgentCredentialResponseDto> {
    const user = await this.dataSource.transaction(async (manager) => {
      const credential = await manager.findOne(AgentCredential, {
        where: { userId },
        relations: { user: true },
      });
      if (!credential) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'No agent application found',
        });
      }
      const now = new Date();

      if (dto.decision === 'verified') {
        if (credential.expiryDate <= today()) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'This license has expired and cannot be verified',
          });
        }
        credential.status = ReviewStatus.VERIFIED;
        credential.rejectionReason = null;
        await manager.update(
          AgentDocument,
          { credentialId: credential.id, status: DocumentStatus.PENDING },
          { status: DocumentStatus.APPROVED, reviewedBy: admin.id, reviewedAt: now },
        );
        const account = credential.user;
        account.verifiedAt = now;
        if (account.status === UserStatus.PENDING) {
          account.status = UserStatus.ACTIVE;
        }
        await manager.save(User, account);
      } else {
        credential.status = ReviewStatus.REJECTED;
        credential.rejectionReason = dto.reason ?? 'Rejected by admin';
        await manager.update(User, { id: userId }, { verifiedAt: null });
      }
      credential.reviewedBy = admin.id;
      credential.reviewedAt = now;
      await manager.save(AgentCredential, credential);
      return credential.user;
    });

    const name = this.fullName(user);
    const approved = dto.decision === 'verified';
    await this.notifications.notifyUser(userId, {
      type: 'prc',
      title: approved ? 'PRC license approved' : 'PRC license rejected',
      body: approved
        ? 'You are now PRC Verified and can post listings.'
        : `Reason: ${dto.reason ?? ''}`,
      link: '/agent?tab=verification',
    });
    await this.activity.log(
      admin.id,
      'agents',
      approved ? 'agent.verified' : 'agent.rejected',
      `${approved ? 'Verified' : 'Rejected'} agent ${name}`,
      `/admin?tab=verification&focus=${userId}`,
    );
    return this.getAgentCredential(userId, true);
  }

  async reviewDocument(
    admin: RequestUser,
    userId: number,
    documentId: number,
    dto: DocumentDecisionDto,
  ): Promise<AgentDocumentResponseDto> {
    const document = await this.documentsRepository.findOne({
      where: { id: documentId },
      relations: { credential: true },
    });
    if (!document || document.credential.userId !== userId) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Document not found',
      });
    }
    document.status =
      dto.status === 'approved' ? DocumentStatus.APPROVED : DocumentStatus.REJECTED;
    document.rejectionReason = dto.status === 'rejected' ? (dto.reason ?? null) : null;
    document.reviewedBy = admin.id;
    document.reviewedAt = new Date();
    await this.documentsRepository.save(document);

    if (document.status === DocumentStatus.REJECTED) {
      await this.notifications.notifyUser(userId, {
        type: 'prc',
        title: `${AGENT_DOCUMENT_KINDS[document.kind].label} needs a new copy`,
        body: dto.reason ?? '',
        link: '/agent?tab=verification',
      });
    }
    return this.toDocumentDto(document, true);
  }

  // ---------------------------------------------------------- buyer ID checks

  async saveBuyerCheck(
    manager: EntityManager,
    userId: number,
    dto: BuyerIdDto,
    photo: StoredDocument,
  ): Promise<{ publicId: string; mimeType?: string } | null> {
    const repo = manager.getRepository(BuyerIdCheck);
    let check = await repo.findOneBy({ userId });
    const replaced = check?.filePublicId
      ? { publicId: check.filePublicId, mimeType: check.mimeType ?? undefined }
      : null;
    if (!check) {
      check = repo.create({ userId });
    }
    check.phone = dto.phone;
    check.idType = dto.idType;
    check.idLast4 = dto.idNumber.slice(-4);
    check.filePublicId = photo.publicId;
    check.fileName = photo.fileName;
    check.mimeType = photo.mimeType;
    check.sizeBytes = photo.sizeBytes;
    check.status = ReviewStatus.PENDING_REVIEW;
    check.rejectionReason = null;
    check.reviewedBy = null;
    check.reviewedAt = null;
    check.consentAt = new Date();
    await repo.save(check);
    await manager.update(User, { id: userId }, { phone: dto.phone });
    return replaced;
  }

  async announceBuyerCheck(userId: number, fullName: string): Promise<void> {
    await this.notifications.notifyRole(Role.ADMIN, {
      type: 'buyer_id',
      title: 'Buyer ID submitted',
      body: `${fullName} submitted an ID for review.`,
      link: `/admin?tab=verification&focus=${userId}`,
    });
  }

  async submitBuyerCheck(
    currentUser: RequestUser,
    dto: BuyerIdDto,
    files: UploadedFileMap | undefined,
  ): Promise<BuyerIdCheckResponseDto> {
    const { file, mime } = this.validateBuyerFile(files);
    const [stored] = await this.uploadDocuments(
      [{ kind: 'id_photo', file, mime }],
      `buyers/${currentUser.id}`,
    );
    let replaced: { publicId: string; mimeType?: string } | null;
    try {
      replaced = await this.dataSource.transaction((manager) =>
        this.saveBuyerCheck(manager, currentUser.id, dto, stored),
      );
    } catch (error) {
      await this.discardDocuments([stored]);
      throw error;
    }
    if (replaced) {
      await this.discardDocuments([replaced]);
    }
    const user = await this.findUserOrFail(currentUser.id);
    await this.announceBuyerCheck(user.id, this.fullName(user));
    return this.getBuyerCheck(currentUser.id, true);
  }

  async getBuyerCheck(
    userId: number,
    withLink: boolean,
  ): Promise<BuyerIdCheckResponseDto> {
    const check = await this.buyerChecksRepository.findOne({
      where: { userId },
      relations: { user: true },
    });
    if (!check) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No ID check found',
      });
    }
    return this.toBuyerDto(check, withLink);
  }

  async listBuyerChecks(
    query: QueryVerificationDto,
  ): Promise<PaginatedResult<BuyerIdCheckResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.buyerChecksRepository
      .createQueryBuilder('check')
      .innerJoinAndSelect('check.user', 'user')
      .orderBy('check.updatedAt', 'DESC')
      .addOrderBy('check.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status !== undefined) {
      qb.andWhere('check.status = :status', { status: query.status });
    }
    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => this.toBuyerDto(item, false)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async reviewBuyer(
    admin: RequestUser,
    userId: number,
    dto: ReviewDecisionDto,
  ): Promise<BuyerIdCheckResponseDto> {
    const check = await this.buyerChecksRepository.findOne({
      where: { userId },
      relations: { user: true },
    });
    if (!check) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No ID check found',
      });
    }
    const approved = dto.decision === 'verified';
    check.status = approved ? ReviewStatus.VERIFIED : ReviewStatus.REJECTED;
    check.rejectionReason = approved ? null : (dto.reason ?? 'Rejected by admin');
    check.reviewedBy = admin.id;
    check.reviewedAt = new Date();
    await this.buyerChecksRepository.save(check);

    await this.notifications.notifyUser(userId, {
      type: 'buyer_id',
      title: approved ? 'Identity verified' : 'Identity check rejected',
      body: approved ? 'You can now message agents.' : `Reason: ${dto.reason ?? ''}`,
      link: '/account#idcheck',
    });
    await this.activity.log(
      admin.id,
      'verification',
      approved ? 'buyer.verified' : 'buyer.rejected',
      `${approved ? 'Verified' : 'Rejected'} buyer ID of ${this.fullName(check.user)}`,
      `/admin?tab=verification&focus=${userId}`,
    );
    return this.toBuyerDto(check, true);
  }

  async isBuyerVerified(userId: number): Promise<boolean> {
    return this.buyerChecksRepository.existsBy({
      userId,
      status: ReviewStatus.VERIFIED,
    });
  }

  async summary(): Promise<{ agentsPending: number; buyersPending: number }> {
    const [agentsPending, buyersPending] = await Promise.all([
      this.credentialsRepository.countBy({ status: ReviewStatus.PENDING_REVIEW }),
      this.buyerChecksRepository.countBy({ status: ReviewStatus.PENDING_REVIEW }),
    ]);
    return { agentsPending, buyersPending };
  }

  assertSelf(currentUser: RequestUser, role: Role): void {
    if (currentUser.role !== role) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: `Only ${role} accounts can use this route`,
      });
    }
  }

  // ------------------------------------------------------------------ helpers

  private async findUserOrFail(userId: number): Promise<User> {
    const user = await this.usersRepository.findOneBy({ id: userId });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }
    return user;
  }

  private fullName(user: User): string {
    return `${user.firstName} ${user.lastName}`.trim();
  }

  private addDays(isoDate: string, days: number): string {
    const date = new Date(`${isoDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  private toDocumentDto(
    document: AgentDocument,
    withLink: boolean,
  ): AgentDocumentResponseDto {
    return {
      id: document.id,
      kind: document.kind,
      label: AGENT_DOCUMENT_KINDS[document.kind]?.label ?? document.kind,
      fileName: document.fileName,
      mimeType: document.mimeType,
      status: document.status,
      rejectionReason: document.rejectionReason,
      url: withLink ? this.safeLink(document.filePublicId, document.mimeType) : null,
    };
  }

  private toCredentialDto(
    credential: AgentCredential,
    withLinks: boolean,
  ): AgentCredentialResponseDto {
    const order = AGENT_DOCUMENT_KIND_VALUES;
    return {
      userId: credential.userId,
      fullName: credential.user ? this.fullName(credential.user) : '',
      prcLicenseNo: credential.prcLicenseNo,
      licenseType: credential.licenseType,
      expiryDate: credential.expiryDate,
      expired: credential.expiryDate < today(),
      yearsExperience: credential.yearsExperience,
      areasServed: credential.areasServed,
      supervisingBroker: credential.supervisingBroker,
      tin: credential.tin,
      status: credential.status,
      rejectionReason: credential.rejectionReason,
      reviewedAt: credential.reviewedAt,
      accountStatus: credential.user?.status ?? UserStatus.PENDING,
      documents: [...(credential.documents ?? [])]
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
        .map((document) => this.toDocumentDto(document, withLinks)),
      createdAt: credential.createdAt,
    };
  }

  private toBuyerDto(check: BuyerIdCheck, withLink: boolean): BuyerIdCheckResponseDto {
    return {
      userId: check.userId,
      fullName: check.user ? this.fullName(check.user) : '',
      phone: check.phone,
      idType: check.idType,
      idLast4: check.idLast4,
      fileName: check.fileName,
      url:
        withLink && check.filePublicId && check.mimeType
          ? this.safeLink(check.filePublicId, check.mimeType)
          : null,
      status: check.status,
      rejectionReason: check.rejectionReason,
      reviewedAt: check.reviewedAt,
      createdAt: check.createdAt,
    };
  }

  private safeLink(publicId: string, mimeType: string): string | null {
    if (publicId.startsWith('seed/')) {
      // Seeded demo rows have no real file behind them.
      return null;
    }
    try {
      return this.cloudinary.getPrivateDocumentUrl(publicId, mimeType);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Could not sign document link: ${reason}`);
      return null;
    }
  }
}
