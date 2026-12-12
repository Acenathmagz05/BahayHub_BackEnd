import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { DataSource } from 'typeorm';
import {
  ErrorCode,
  IS_PUBLIC_KEY,
  Role,
  ROLES_KEY,
  UserStatus,
  VerifiedAgentGuard,
} from '../common';
import { DealType, PaymentRecordStatus } from '../deals/entities/payment-record.entity';
import { ReviewStatus } from '../verification/verification.enums';
import { AgentsController } from './agents.controller';
import { AgentsService } from './agents.service';

describe('AgentsService.getMyOverview', () => {
  let service: AgentsService;
  let queryMock: jest.Mock;

  beforeEach(() => {
    queryMock = jest.fn();
    const dataSource = {
      query: queryMock,
    } as unknown as DataSource;
    service = new AgentsService(dataSource);
  });

  it('returns aggregated overview data for a verified active agent', async () => {
    const now = new Date('2026-12-01T08:00:00.000Z');
    queryMock
      // 1. agentRow
      .mockResolvedValueOnce([
        {
          id: '2',
          first_name: 'Anthony',
          last_name: 'Adlawon',
          email: 'anthony@bahayhub.ph',
          phone: '09171234567',
          status: UserStatus.ACTIVE,
          verified_at: now,
          photo_url: 'https://res.cloudinary.com/demo/image/upload/agent.jpg',
          title: 'Real Estate Broker · Butuan City',
          about: 'Serving Libertad and Ampayon.',
        },
      ])
      // 2. credentialRows
      .mockResolvedValueOnce([
        {
          status: ReviewStatus.VERIFIED,
          prc_license_no: '0012345',
          expiry_date: '2029-12-31',
          rejection_reason: null,
          documents_count: 6,
        },
      ])
      // 3. attentionRows
      .mockResolvedValueOnce([
        {
          open_inquiries: 3,
          unread_messages: 2,
          pending_appointments: 1,
          pending_offers: 4,
          pending_deals: 1,
        },
      ])
      // 4. earningsRows
      .mockResolvedValueOnce([
        {
          commission_earned: '350000.00',
          commission_pending: '120000.50',
          paid_sales: '3500000.00',
          deals_recorded: 4,
        },
      ])
      // 5. weeklyRows
      .mockResolvedValueOnce([
        { week_start: '2026-11-24', amount: '0', count: 0 },
        { week_start: '2026-12-01', amount: '3500000.00', count: 1 },
      ])
      // 6. metricsRows
      .mockResolvedValueOnce([
        {
          active_listings: 6,
          draft_listings: 1,
          awaiting_review_listings: 2,
          closed_deals: 3,
          rating: '4.8',
          review_count: 5,
        },
      ])
      // 7. recentDealRows
      .mockResolvedValueOnce([
        {
          id: '12',
          reference: 'PAY-0012',
          record_date: '2026-12-01',
          deal_type: DealType.SALE,
          client_name: 'Juan Dela Cruz',
          property_id: '7',
          property_title: 'Modern House in Libertad',
          location: 'Libertad, Butuan City',
          amount: '3500000.00',
          commission: '350000.00',
          status: PaymentRecordStatus.PAID,
          is_demo: true,
          created_at: now,
        },
      ])
      // 8. recentActivityRows
      .mockResolvedValueOnce([
        {
          id: '44',
          type: 'inquiry',
          title: 'New inquiry',
          body: 'Juan asked about viewing availability.',
          link: '/agent?tab=requests&focus=5',
          read_at: null,
          created_at: now,
        },
      ]);

    const result = await service.getMyOverview(2);

    expect(result).toEqual({
      agent: {
        id: 2,
        slug: 'anthony-adlawon',
        firstName: 'Anthony',
        lastName: 'Adlawon',
        name: 'Anthony Adlawon',
        email: 'anthony@bahayhub.ph',
        phone: '09171234567',
        status: UserStatus.ACTIVE,
        prcVerified: true,
        photoUrl: 'https://res.cloudinary.com/demo/image/upload/agent.jpg',
        title: 'Real Estate Broker · Butuan City',
        about: 'Serving Libertad and Ampayon.',
      },
      verification: {
        status: ReviewStatus.VERIFIED,
        prcLicenseNo: '0012345',
        expiryDate: '2029-12-31',
        expired: false,
        rejectionReason: null,
        documentsCount: 6,
      },
      needsAttention: {
        openInquiries: 3,
        unreadMessages: 2,
        pendingAppointments: 1,
        pendingOffers: 4,
        pendingDeals: 1,
        licenseUnverified: false,
      },
      earnings: {
        commissionEarned: 350000,
        commissionPending: 120000.5,
        paidSales: 3500000,
        dealsRecorded: 4,
        weekly: [
          { weekStart: '2026-11-24', amount: 0, count: 0 },
          { weekStart: '2026-12-01', amount: 3500000, count: 1 },
        ],
      },
      metrics: {
        activeListings: 6,
        draftListings: 1,
        awaitingReviewListings: 2,
        closedDeals: 3,
        rating: 4.8,
        reviewCount: 5,
      },
      recentDeals: [
        {
          id: 12,
          reference: 'PAY-0012',
          recordDate: '2026-12-01',
          dealType: DealType.SALE,
          clientName: 'Juan Dela Cruz',
          propertyId: 7,
          propertyTitle: 'Modern House in Libertad',
          location: 'Libertad, Butuan City',
          amount: 3500000,
          commission: 350000,
          status: PaymentRecordStatus.PAID,
          isDemo: true,
          createdAt: now,
        },
      ],
      recentActivity: [
        {
          id: 44,
          type: 'inquiry',
          title: 'New inquiry',
          body: 'Juan asked about viewing availability.',
          link: '/agent?tab=requests&focus=5',
          readAt: null,
          createdAt: now,
        },
      ],
    });
  });

  it('returns overview with licenseUnverified=true for a PENDING agent', async () => {
    queryMock
      .mockResolvedValueOnce([
        {
          id: '9',
          first_name: 'Maria',
          last_name: 'Santos',
          email: 'maria@bahayhub.ph',
          phone: null,
          status: UserStatus.PENDING,
          verified_at: null,
          photo_url: null,
          title: null,
          about: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          status: ReviewStatus.PENDING_REVIEW,
          prc_license_no: '0099999',
          expiry_date: '2028-06-30',
          rejection_reason: null,
          documents_count: 6,
        },
      ])
      .mockResolvedValueOnce([
        {
          open_inquiries: 0,
          unread_messages: 0,
          pending_appointments: 0,
          pending_offers: 0,
          pending_deals: 0,
        },
      ])
      .mockResolvedValueOnce([
        {
          commission_earned: '0',
          commission_pending: '0',
          paid_sales: '0',
          deals_recorded: 0,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          active_listings: 0,
          draft_listings: 0,
          awaiting_review_listings: 0,
          closed_deals: 0,
          rating: null,
          review_count: 0,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await service.getMyOverview(9);

    expect(result.agent.status).toBe(UserStatus.PENDING);
    expect(result.agent.prcVerified).toBe(false);
    expect(result.verification).toEqual({
      status: ReviewStatus.PENDING_REVIEW,
      prcLicenseNo: '0099999',
      expiryDate: '2028-06-30',
      expired: false,
      rejectionReason: null,
      documentsCount: 6,
    });
    expect(result.needsAttention.licenseUnverified).toBe(true);
    expect(result.metrics).toEqual({
      activeListings: 0,
      draftListings: 0,
      awaitingReviewListings: 0,
      closedDeals: 0,
      rating: 0,
      reviewCount: 0,
    });
    expect(result.recentDeals).toEqual([]);
    expect(result.recentActivity).toEqual([]);
  });

  it('throws 404 NOT_FOUND when agent does not exist', async () => {
    queryMock.mockResolvedValueOnce([]);

    await expect(service.getMyOverview(999)).rejects.toThrow(NotFoundException);

    queryMock.mockResolvedValueOnce([]);
    try {
      await service.getMyOverview(999);
      fail('Expected NotFoundException');
    } catch (error) {
      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).getResponse()).toMatchObject({
        code: ErrorCode.NOT_FOUND,
      });
    }
  });

  it('protects GET /agents/me/overview with JwtAuthGuard + Role.AGENT and allows pending agents', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AgentsController.prototype,
      'myOverview',
    )?.value as object;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([Role.AGENT]);

    const guards =
      (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[]) ?? [];
    expect(guards).not.toContain(VerifiedAgentGuard);
  });
});
