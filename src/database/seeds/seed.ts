import bcrypt from 'bcrypt';
import { AppointmentStatusName, APPOINTMENT_STATUS_IDS } from '../../appointment-statuses';
import { Amenity } from '../../amenities/entities/amenity.entity';
import { Appointment } from '../../appointments/entities/appointment.entity';
import { Role as RoleName, UserStatus } from '../../common';
import { BUTUAN_BARANGAYS } from '../../meta/butuan-barangays';
import { Address } from '../../properties/entities/address.entity';
import { Property } from '../../properties/entities/property.entity';
import { ListingType, PropertyStatus } from '../../properties/enums/property.enum';
import { PropertyImage } from '../../property-images/entities/property-image.entity';
import { PropertyType } from '../../property-types/entities/property-type.entity';
import { Reservation } from '../../reservations/entities/reservation.entity';
import { ReservationStatus } from '../../reservations/enums/reservation-status.enum';
import { Role } from '../../roles/entities/role.entity';
import { User } from '../../users/entities/user.entity';
import { AppDataSource } from '../data-source';

const BCRYPT_ROUNDS = 12;
const DEFAULT_TEST_PASSWORD = 'BahayHub123!';

interface SeedUserSpec {
  role: RoleName;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

interface SeedPropertySpec {
  title: string;
  description: string;
  typeName: string;
  listingType: ListingType;
  price: number;
  reservationFee: number | null;
  isNewDevelopment: boolean;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqm: number | null;
  lotAreaSqm: number | null;
  street: string;
  barangay: string;
  agentEmail: string;
  amenityNames: string[];
  imageCount: number;
}

interface SeedAppointmentSpec {
  propertyTitle: string;
  clientEmail: string;
  status: AppointmentStatusName;
  dayOffset: number;
  manilaHour: number;
  manilaMinute: 0 | 30;
  notes: string;
}

interface SeedReservationSpec {
  propertyTitle: string;
  clientEmail: string;
  status: ReservationStatus;
  notes: string;
  cancelReason?: string;
}

/**
 * Builds a UTC Date corresponding to a Manila-time (UTC+8) 30-minute slot.
 */
function buildManilaSlot(
  dayOffset: number,
  manilaHour: number,
  manilaMinute: 0 | 30,
): Date {
  const now = new Date();
  const baseUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + dayOffset,
    0,
    0,
    0,
    0,
  );
  // Asia/Manila is UTC+8, so subtract 8 hours from Manila wall-clock time.
  return new Date(
    baseUtcMidnight + (manilaHour - 8) * 60 * 60 * 1000 + manilaMinute * 60 * 1000,
  );
}

const SEED_ROLES: Array<{ name: RoleName; description: string }> = [
  {
    name: RoleName.ADMIN,
    description: 'Platform administrator with full management access',
  },
  {
    name: RoleName.AGENT,
    description: 'Verified real estate agent managing Butuan City listings',
  },
  {
    name: RoleName.CLIENT,
    description: 'Registered buyer or renter browsing and booking viewings',
  },
];

const SEED_USERS: SeedUserSpec[] = [
  {
    role: RoleName.ADMIN,
    firstName: 'Mateo',
    lastName: 'Villanueva',
    email: 'admin@bahayhub.local',
    phone: '09171000001',
  },
  {
    role: RoleName.AGENT,
    firstName: 'Clarisse',
    lastName: 'Mendoza',
    email: 'agent.clarisse@bahayhub.local',
    phone: '09171000002',
  },
  {
    role: RoleName.AGENT,
    firstName: 'Rafael',
    lastName: 'Dizon',
    email: 'agent.rafael@bahayhub.local',
    phone: '09171000003',
  },
  {
    role: RoleName.AGENT,
    firstName: 'camille',
    lastName: 'Soriano',
    email: 'agent.camille@bahayhub.local',
    phone: '09171000004',
  },
  {
    role: RoleName.CLIENT,
    firstName: 'Paolo',
    lastName: 'Reyes',
    email: 'client.paolo@bahayhub.local',
    phone: '09181000001',
  },
  {
    role: RoleName.CLIENT,
    firstName: 'Hannah',
    lastName: 'Bautista',
    email: 'client.hannah@bahayhub.local',
    phone: '09181000002',
  },
  {
    role: RoleName.CLIENT,
    firstName: 'Miguel',
    lastName: 'Castillo',
    email: 'client.miguel@bahayhub.local',
    phone: '09181000003',
  },
  {
    role: RoleName.CLIENT,
    firstName: 'Bianca',
    lastName: 'Navarro',
    email: 'client.bianca@bahayhub.local',
    phone: '09181000004',
  },
  {
    role: RoleName.CLIENT,
    firstName: 'Joshua',
    lastName: 'Aquino',
    email: 'client.joshua@bahayhub.local',
    phone: '09181000005',
  },
];

const SEED_PROPERTY_TYPES: string[] = [
  'House and Lot',
  'Condominium',
  'Townhouse',
  'Apartment',
  'Vacant Lot',
  'Commercial',
];

const SEED_AMENITIES: Array<{ name: string; icon: string }> = [
  { name: 'Parking', icon: 'car' },
  { name: 'Wi-Fi Ready', icon: 'wifi' },
  { name: 'Swimming Pool', icon: 'waves' },
  { name: '24/7 Security', icon: 'shield-check' },
  { name: 'Garden', icon: 'trees' },
  { name: 'Fully Furnished', icon: 'sofa' },
  { name: 'Pet Friendly', icon: 'paw-print' },
  { name: 'Near School', icon: 'graduation-cap' },
];

const SEED_PROPERTIES: SeedPropertySpec[] = [
  {
    title: 'Modern 3BR Bungalow in Libertad',
    description:
      'Spacious single-storey family home near Robinsons Place Butuan with landscaped front yard and covered carport.',
    typeName: 'House and Lot',
    listingType: ListingType.SALE,
    price: 4850000,
    reservationFee: 5000,
    isNewDevelopment: false,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 120,
    lotAreaSqm: 180,
    street: '14 Narra Street, Camella Homes',
    barangay: 'Libertad',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Parking', '24/7 Security', 'Garden', 'Near School'],
    imageCount: 4,
  },
  {
    title: 'Ampayon Two-Storey Family Residence',
    description:
      'Well-maintained two-storey house minutes away from Caraga State University, ideal for growing families.',
    typeName: 'House and Lot',
    listingType: ListingType.SALE,
    price: 5600000,
    reservationFee: 5000,
    isNewDevelopment: true,
    bedrooms: 4,
    bathrooms: 3,
    floorAreaSqm: 165,
    lotAreaSqm: 200,
    street: 'Block 7 Lot 12, Hillside Subdivision',
    barangay: 'Ampayon',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Parking', 'Wi-Fi Ready', 'Near School'],
    imageCount: 5,
  },
  {
    title: 'Doongan Corner House with Garden',
    description:
      'Bright corner lot residence featuring high ceilings, granite kitchen counter, and shaded outdoor patio.',
    typeName: 'House and Lot',
    listingType: ListingType.SALE,
    price: 4200000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 110,
    lotAreaSqm: 160,
    street: '28 Molave Avenue',
    barangay: 'Doongan',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Parking', 'Garden', 'Pet Friendly'],
    imageCount: 3,
  },
  {
    title: 'Baan KM 3 Executive Home for Rent',
    description:
      'Semi-furnished executive house along a quiet residential street with easy access to national highway.',
    typeName: 'House and Lot',
    listingType: ListingType.RENT,
    price: 28000,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 130,
    lotAreaSqm: 175,
    street: '9 Acacia Lane',
    barangay: 'Baan KM 3',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Parking', 'Wi-Fi Ready', '24/7 Security'],
    imageCount: 4,
  },
  {
    title: 'Skyline Condo 1BR Unit in Ambago',
    description:
      'Brand-new 1-bedroom condominium unit with balcony view, access to clubhouse pool, and 24-hour lobby security.',
    typeName: 'Condominium',
    listingType: ListingType.SALE,
    price: 3150000,
    reservationFee: 5000,
    isNewDevelopment: true,
    bedrooms: 1,
    bathrooms: 1,
    floorAreaSqm: 38,
    lotAreaSqm: null,
    street: 'Unit 504, Agusan Residences',
    barangay: 'Ambago',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Swimming Pool', '24/7 Security', 'Wi-Fi Ready'],
    imageCount: 4,
  },
  {
    title: 'Furnished Studio Condo near Downtown',
    description:
      'Move-in ready studio condo with inverter aircon, kitchenette, and fiber internet provision.',
    typeName: 'Condominium',
    listingType: ListingType.RENT,
    price: 16500,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 1,
    bathrooms: 1,
    floorAreaSqm: 28,
    lotAreaSqm: null,
    street: 'Unit 308, Butuan Central Tower',
    barangay: 'Holy Redeemer Pob.',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Wi-Fi Ready', 'Fully Furnished', '24/7 Security'],
    imageCount: 3,
  },
  {
    title: 'Buhangin 2BR Condo with Pool Access',
    description:
      'Contemporary two-bedroom condo unit suited for professionals and small families in Buhangin.',
    typeName: 'Condominium',
    listingType: ListingType.SALE,
    price: 4100000,
    reservationFee: null,
    isNewDevelopment: true,
    bedrooms: 2,
    bathrooms: 2,
    floorAreaSqm: 56,
    lotAreaSqm: null,
    street: 'Unit 702, Verde Residences',
    barangay: 'Buhangin Pob.',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Swimming Pool', 'Parking', '24/7 Security', 'Fully Furnished'],
    imageCount: 5,
  },
  {
    title: 'Villa Kananga Newly Built Townhouse',
    description:
      'Modern two-storey townhouse in a gated community with dedicated parking and laundry area.',
    typeName: 'Townhouse',
    listingType: ListingType.SALE,
    price: 2950000,
    reservationFee: 5000,
    isNewDevelopment: true,
    bedrooms: 2,
    bathrooms: 2,
    floorAreaSqm: 78,
    lotAreaSqm: 65,
    street: 'Lot 4 Block 2, Kananga Place',
    barangay: 'Villa Kananga',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Parking', '24/7 Security', 'Near School'],
    imageCount: 4,
  },
  {
    title: 'San Vicente Cozy Townhouse for Rent',
    description:
      'Clean and secure two-bedroom townhouse near schools, markets, and public transport.',
    typeName: 'Townhouse',
    listingType: ListingType.RENT,
    price: 18000,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqm: 72,
    lotAreaSqm: 60,
    street: '19 Mahogany Street',
    barangay: 'San Vicente',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Parking', 'Pet Friendly', 'Near School'],
    imageCount: 3,
  },
  {
    title: 'Bancasi Airport-View Townhouse',
    description:
      'Convenient townhouse five minutes from Bancasi Airport, ideal for frequent travelers.',
    typeName: 'Townhouse',
    listingType: ListingType.SALE,
    price: 3250000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 85,
    lotAreaSqm: 72,
    street: '45 Sampaguita Drive',
    barangay: 'Bancasi',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Parking', 'Wi-Fi Ready'],
    imageCount: 3,
  },
  {
    title: 'Ampayon Student-Friendly 2BR Apartment',
    description:
      'Affordable two-bedroom apartment unit walking distance from Caraga State University.',
    typeName: 'Apartment',
    listingType: ListingType.RENT,
    price: 12000,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqm: 48,
    lotAreaSqm: null,
    street: 'Door 3, Mabini Apartments',
    barangay: 'Ampayon',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Wi-Fi Ready', 'Near School', 'Pet Friendly'],
    imageCount: 3,
  },
  {
    title: 'Limaha Poblacion 1BR Apartment',
    description:
      'Quiet ground-floor apartment in the heart of Limaha with CCTV and gated entrance.',
    typeName: 'Apartment',
    listingType: ListingType.RENT,
    price: 9500,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 1,
    bathrooms: 1,
    floorAreaSqm: 34,
    lotAreaSqm: null,
    street: '102 Zamora Street',
    barangay: 'Limaha Pob.',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Wi-Fi Ready', '24/7 Security'],
    imageCount: 3,
  },
  {
    title: 'Port Poyohon Furnished Apartment Suite',
    description:
      'Bright upper-floor apartment suite with balcony, queen bed, dining set, and split-type AC.',
    typeName: 'Apartment',
    listingType: ListingType.RENT,
    price: 15000,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 1,
    bathrooms: 1,
    floorAreaSqm: 42,
    lotAreaSqm: null,
    street: '77 Ochoa Avenue',
    barangay: 'Port Poyohon Pob.',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Fully Furnished', 'Wi-Fi Ready', 'Parking'],
    imageCount: 4,
  },
  {
    title: 'Tiniwisan 350sqm Residential Vacant Lot',
    description:
      'Flat, titled residential lot ready for construction along a cemented barangay road.',
    typeName: 'Vacant Lot',
    listingType: ListingType.SALE,
    price: 1750000,
    reservationFee: 5000,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 0,
    floorAreaSqm: null,
    lotAreaSqm: 350,
    street: 'Purok 4, Tiniwisan Road',
    barangay: 'Tiniwisan',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Near School', 'Garden'],
    imageCount: 3,
  },
  {
    title: 'Taguibo Corner Commercial-Residential Lot',
    description:
      'High-visibility 500sqm corner lot suitable for a family compound or neighborhood store.',
    typeName: 'Vacant Lot',
    listingType: ListingType.SALE,
    price: 2600000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 0,
    floorAreaSqm: null,
    lotAreaSqm: 500,
    street: 'National Highway Junction',
    barangay: 'Taguibo',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Parking', 'Near School'],
    imageCount: 3,
  },
  {
    title: 'Pianing Rolling Farm & Residential Lot',
    description:
      'Peaceful 800sqm titled lot with mature fruit trees and cool breeze overlooking green hills.',
    typeName: 'Vacant Lot',
    listingType: ListingType.SALE,
    price: 1400000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 0,
    floorAreaSqm: null,
    lotAreaSqm: 800,
    street: 'Purok 2, Upper Pianing',
    barangay: 'Pianing',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Garden', 'Pet Friendly'],
    imageCount: 3,
  },
  {
    title: 'Agusan Pequeño Coastal Lot',
    description:
      '300sqm residential lot near the bayfront road with clean title and utilities nearby.',
    typeName: 'Vacant Lot',
    listingType: ListingType.SALE,
    price: 1550000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 0,
    floorAreaSqm: null,
    lotAreaSqm: 300,
    street: '18 Bayview Street',
    barangay: 'Agusan Pequeño',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Parking', 'Garden'],
    imageCount: 3,
  },
  {
    title: 'Libertad Highway Commercial Space',
    description:
      'Ground-floor commercial unit along J.C. Aquino Avenue with glass storefront and customer parking.',
    typeName: 'Commercial',
    listingType: ListingType.RENT,
    price: 45000,
    reservationFee: 2000,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 2,
    floorAreaSqm: 110,
    lotAreaSqm: null,
    street: '310 J.C. Aquino Avenue',
    barangay: 'Libertad',
    agentEmail: 'agent.camille@bahayhub.local',
    amenityNames: ['Parking', 'Wi-Fi Ready', '24/7 Security'],
    imageCount: 4,
  },
  {
    title: 'Langihan Two-Storey Commercial Building',
    description:
      'Prime commercial building near Langihan Public Market, ideal for retail, clinic, or office use.',
    typeName: 'Commercial',
    listingType: ListingType.SALE,
    price: 12500000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 0,
    bathrooms: 4,
    floorAreaSqm: 280,
    lotAreaSqm: 220,
    street: '55 Langihan Road',
    barangay: 'Doongan',
    agentEmail: 'agent.clarisse@bahayhub.local',
    amenityNames: ['Parking', '24/7 Security'],
    imageCount: 4,
  },
  {
    title: 'Masao Beachfront Resort Cottage',
    description:
      'Charming coastal house in Masao with wide veranda, ocean breeze, and spacious lawn.',
    typeName: 'House and Lot',
    listingType: ListingType.RENT,
    price: 32000,
    reservationFee: null,
    isNewDevelopment: false,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 140,
    lotAreaSqm: 260,
    street: '12 Sunset Boulevard, Masao',
    barangay: 'Masao',
    agentEmail: 'agent.rafael@bahayhub.local',
    amenityNames: ['Parking', 'Garden', 'Pet Friendly', 'Fully Furnished'],
    imageCount: 5,
  },
];

const SEED_APPOINTMENTS: SeedAppointmentSpec[] = [
  {
    propertyTitle: 'Modern 3BR Bungalow in Libertad',
    clientEmail: 'client.paolo@bahayhub.local',
    status: 'pending',
    dayOffset: 2,
    manilaHour: 9,
    manilaMinute: 0,
    notes: 'Interested in checking the carport clearance and kitchen layout.',
  },
  {
    propertyTitle: 'Ampayon Two-Storey Family Residence',
    clientEmail: 'client.hannah@bahayhub.local',
    status: 'pending',
    dayOffset: 3,
    manilaHour: 10,
    manilaMinute: 30,
    notes: 'Morning viewing with family.',
  },
  {
    propertyTitle: 'Skyline Condo 1BR Unit in Ambago',
    clientEmail: 'client.miguel@bahayhub.local',
    status: 'pending',
    dayOffset: 4,
    manilaHour: 14,
    manilaMinute: 0,
    notes: 'Would like to inspect the balcony and clubhouse amenities.',
  },
  {
    propertyTitle: 'Doongan Corner House with Garden',
    clientEmail: 'client.bianca@bahayhub.local',
    status: 'confirmed',
    dayOffset: 2,
    manilaHour: 15,
    manilaMinute: 30,
    notes: 'Confirmed afternoon walkthrough.',
  },
  {
    propertyTitle: 'Furnished Studio Condo near Downtown',
    clientEmail: 'client.joshua@bahayhub.local',
    status: 'confirmed',
    dayOffset: 5,
    manilaHour: 11,
    manilaMinute: 0,
    notes: 'Checking unit furnishings and fiber readiness.',
  },
  // Cancelled slot later rebooked by another client at the exact same property + time
  {
    propertyTitle: 'Villa Kananga Newly Built Townhouse',
    clientEmail: 'client.paolo@bahayhub.local',
    status: 'cancelled',
    dayOffset: 6,
    manilaHour: 13,
    manilaMinute: 30,
    notes: 'Schedule conflict; had to cancel viewing.',
  },
  {
    propertyTitle: 'Villa Kananga Newly Built Townhouse',
    clientEmail: 'client.hannah@bahayhub.local',
    status: 'confirmed',
    dayOffset: 6,
    manilaHour: 13,
    manilaMinute: 30,
    notes: 'Rebooked newly opened 1:30 PM slot.',
  },
  {
    propertyTitle: 'Ampayon Student-Friendly 2BR Apartment',
    clientEmail: 'client.miguel@bahayhub.local',
    status: 'cancelled',
    dayOffset: 7,
    manilaHour: 16,
    manilaMinute: 0,
    notes: 'Decided to look for a closer unit.',
  },
  {
    propertyTitle: 'Baan KM 3 Executive Home for Rent',
    clientEmail: 'client.bianca@bahayhub.local',
    status: 'completed',
    dayOffset: -3,
    manilaHour: 10,
    manilaMinute: 0,
    notes: 'Completed viewing with agent Clarisse.',
  },
  {
    propertyTitle: 'Port Poyohon Furnished Apartment Suite',
    clientEmail: 'client.joshua@bahayhub.local',
    status: 'completed',
    dayOffset: -2,
    manilaHour: 14,
    manilaMinute: 30,
    notes: 'Completed walkthrough and discussed lease terms.',
  },
];

const SEED_RESERVATIONS: SeedReservationSpec[] = [
  {
    propertyTitle: 'Modern 3BR Bungalow in Libertad',
    clientEmail: 'client.paolo@bahayhub.local',
    status: ReservationStatus.PENDING,
    notes: 'Requesting reservation; will settle fee in person on Saturday.',
  },
  {
    propertyTitle: 'Modern 3BR Bungalow in Libertad',
    clientEmail: 'client.hannah@bahayhub.local',
    status: ReservationStatus.PENDING,
    notes: 'Backup reservation request if first buyer does not proceed.',
  },
  {
    propertyTitle: 'Skyline Condo 1BR Unit in Ambago',
    clientEmail: 'client.miguel@bahayhub.local',
    status: ReservationStatus.CONFIRMED,
    notes: 'Reservation fee settled face to face with agent Rafael.',
  },
  {
    propertyTitle: 'Doongan Corner House with Garden',
    clientEmail: 'client.bianca@bahayhub.local',
    status: ReservationStatus.CANCELLED,
    notes: 'Initial reservation request.',
    cancelReason: 'Client opted for another location in Butuan.',
  },
  {
    propertyTitle: 'Bancasi Airport-View Townhouse',
    clientEmail: 'client.joshua@bahayhub.local',
    status: ReservationStatus.COMPLETED,
    notes: 'Sale finalized and deed of sale signed.',
  },
  {
    propertyTitle: 'San Vicente Cozy Townhouse for Rent',
    clientEmail: 'client.paolo@bahayhub.local',
    status: ReservationStatus.COMPLETED,
    notes: 'Lease contract signed and move-in completed.',
  },
];

async function runSeed(): Promise<void> {
  await AppDataSource.initialize();

  try {
    const roleRepo = AppDataSource.getRepository(Role);
    const userRepo = AppDataSource.getRepository(User);
    const propertyTypeRepo = AppDataSource.getRepository(PropertyType);
    const amenityRepo = AppDataSource.getRepository(Amenity);
    const propertyRepo = AppDataSource.getRepository(Property);
    const appointmentRepo = AppDataSource.getRepository(Appointment);
    const reservationRepo = AppDataSource.getRepository(Reservation);

    // 1. Roles
    const rolesByName = new Map<RoleName, Role>();
    for (const spec of SEED_ROLES) {
      let role = await roleRepo.findOne({ where: { name: spec.name } });
      if (!role) {
        role = await roleRepo.save(roleRepo.create(spec));
      }
      rolesByName.set(spec.name, role);
    }
    console.log(`Roles ready: ${rolesByName.size}`);

    // 2. Users
    const passwordHash = await bcrypt.hash(DEFAULT_TEST_PASSWORD, BCRYPT_ROUNDS);
    const usersByEmail = new Map<string, User>();
    for (const spec of SEED_USERS) {
      const normalizedEmail = spec.email.toLowerCase();
      let user = await userRepo.findOne({ where: { email: normalizedEmail } });
      if (!user) {
        const role = rolesByName.get(spec.role);
        if (!role) {
          throw new Error(`Missing role: ${spec.role}`);
        }
        const formattedFirstName =
          spec.firstName.charAt(0).toUpperCase() + spec.firstName.slice(1);
        user = await userRepo.save(
          userRepo.create({
            roleId: role.id,
            firstName: formattedFirstName,
            lastName: spec.lastName,
            email: normalizedEmail,
            passwordHash,
            phone: spec.phone,
            status: UserStatus.ACTIVE,
          }),
        );
      }
      usersByEmail.set(normalizedEmail, user);
    }
    console.log(`Users ready: ${usersByEmail.size}`);

    // 3. Property Types
    const propertyTypesByName = new Map<string, PropertyType>();
    for (const name of SEED_PROPERTY_TYPES) {
      let propertyType = await propertyTypeRepo.findOne({ where: { name } });
      if (!propertyType) {
        propertyType = await propertyTypeRepo.save(
          propertyTypeRepo.create({ name }),
        );
      }
      propertyTypesByName.set(name, propertyType);
    }
    console.log(`Property types ready: ${propertyTypesByName.size}`);

    // 4. Amenities
    const amenitiesByName = new Map<string, Amenity>();
    for (const spec of SEED_AMENITIES) {
      let amenity = await amenityRepo.findOne({ where: { name: spec.name } });
      if (!amenity) {
        amenity = await amenityRepo.save(amenityRepo.create(spec));
      }
      amenitiesByName.set(spec.name, amenity);
    }
    console.log(`Amenities ready: ${amenitiesByName.size}`);

    // 5. Properties, Addresses, Property Images, Property Amenities
    const barangaySet = new Set<string>(BUTUAN_BARANGAYS);
    const propertiesByTitle = new Map<string, Property>();

    for (let i = 0; i < SEED_PROPERTIES.length; i += 1) {
      const spec = SEED_PROPERTIES[i];
      if (!barangaySet.has(spec.barangay)) {
        throw new Error(`Invalid Butuan barangay in seed: ${spec.barangay}`);
      }

      let property = await propertyRepo.findOne({ where: { title: spec.title } });
      if (!property) {
        const agent = usersByEmail.get(spec.agentEmail.toLowerCase());
        const propertyType = propertyTypesByName.get(spec.typeName);
        if (!agent || !propertyType) {
          throw new Error(`Missing agent or property type for "${spec.title}"`);
        }

        const linkedAmenities = spec.amenityNames.map((name) => {
          const amenity = amenitiesByName.get(name);
          if (!amenity) {
            throw new Error(`Missing amenity "${name}" for "${spec.title}"`);
          }
          return amenity;
        });

        property = await AppDataSource.transaction(async (manager) => {
          const address = await manager.getRepository(Address).save(
            manager.getRepository(Address).create({
              street: spec.street,
              barangay: spec.barangay,
              city: 'Butuan City',
              province: 'Agusan del Norte',
              postalCode: '8600',
              country: 'Philippines',
            }),
          );

          const savedProperty = await manager.getRepository(Property).save(
            manager.getRepository(Property).create({
              agentId: agent.id,
              typeId: propertyType.id,
              addressId: address.id,
              title: spec.title,
              description: spec.description,
              price: spec.price,
              reservationFee: spec.reservationFee,
              listingType: spec.listingType,
              status: PropertyStatus.AVAILABLE,
              isNewDevelopment: spec.isNewDevelopment,
              bedrooms: spec.bedrooms,
              bathrooms: spec.bathrooms,
              floorAreaSqm: spec.floorAreaSqm,
              lotAreaSqm: spec.lotAreaSqm,
              amenities: linkedAmenities,
            }),
          );

          const imageRepo = manager.getRepository(PropertyImage);
          const images = Array.from({ length: spec.imageCount }, (_, idx) =>
            imageRepo.create({
              propertyId: savedProperty.id,
              imageUrl: `https://picsum.photos/seed/bahayhub-${i + 1}-${idx + 1}/800/600`,
              caption:
                idx === 0
                  ? `${spec.title} - Main View`
                  : `${spec.title} - Photo ${idx + 1}`,
              isPrimary: idx === 0,
              sortOrder: idx,
            }),
          );
          await imageRepo.save(images);

          return savedProperty;
        });
      }
      propertiesByTitle.set(spec.title, property);
    }
    console.log(`Properties ready: ${propertiesByTitle.size}`);

    // 6. Appointments
    let appointmentsCreated = 0;
    for (const spec of SEED_APPOINTMENTS) {
      const property = propertiesByTitle.get(spec.propertyTitle);
      const client = usersByEmail.get(spec.clientEmail.toLowerCase());
      if (!property || !client) {
        throw new Error(
          `Missing property or client for appointment on "${spec.propertyTitle}"`,
        );
      }
      const statusId = APPOINTMENT_STATUS_IDS[spec.status];
      const existing = await appointmentRepo.findOne({
        where: {
          propertyId: property.id,
          clientId: client.id,
          statusId,
        },
      });
      if (!existing) {
        await appointmentRepo.save(
          appointmentRepo.create({
            propertyId: property.id,
            clientId: client.id,
            statusId,
            scheduledAt: buildManilaSlot(
              spec.dayOffset,
              spec.manilaHour,
              spec.manilaMinute,
            ),
            notes: spec.notes,
          }),
        );
        appointmentsCreated += 1;
      }
    }
    console.log(
      `Appointments ready: ${SEED_APPOINTMENTS.length} (${appointmentsCreated} newly inserted)`,
    );

    // 7. Reservations (keep properties.status in sync inside a transaction)
    let reservationsCreated = 0;
    for (const spec of SEED_RESERVATIONS) {
      const property = propertiesByTitle.get(spec.propertyTitle);
      const client = usersByEmail.get(spec.clientEmail.toLowerCase());
      if (!property || !client) {
        throw new Error(
          `Missing property or client for reservation on "${spec.propertyTitle}"`,
        );
      }

      const existing = await reservationRepo.findOne({
        where: {
          propertyId: property.id,
          clientId: client.id,
          status: spec.status,
        },
      });

      if (!existing) {
        await AppDataSource.transaction(async (manager) => {
          const now = new Date();
          const confirmedAt =
            spec.status === ReservationStatus.CONFIRMED
              ? now
              : spec.status === ReservationStatus.COMPLETED
                ? new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
                : null;
          const cancelledAt =
            spec.status === ReservationStatus.CANCELLED ? now : null;
          const completedAt =
            spec.status === ReservationStatus.COMPLETED ? now : null;

          await manager.getRepository(Reservation).save(
            manager.getRepository(Reservation).create({
              propertyId: property.id,
              clientId: client.id,
              status: spec.status,
              notes: spec.notes,
              confirmedAt,
              cancelledAt,
              completedAt,
              cancelReason: spec.cancelReason ?? null,
            }),
          );

          if (spec.status === ReservationStatus.CONFIRMED) {
            await manager
              .getRepository(Property)
              .update({ id: property.id }, { status: PropertyStatus.RESERVED });
          } else if (spec.status === ReservationStatus.COMPLETED) {
            const finalPropertyStatus =
              property.listingType === ListingType.SALE
                ? PropertyStatus.SOLD
                : PropertyStatus.RENTED;
            await manager
              .getRepository(Property)
              .update({ id: property.id }, { status: finalPropertyStatus });
          }
        });
        reservationsCreated += 1;
      }
    }
    console.log(
      `Reservations ready: ${SEED_RESERVATIONS.length} (${reservationsCreated} newly inserted)`,
    );

    console.log('\nSeeded test accounts (password for all: ' + DEFAULT_TEST_PASSWORD + '):');
    for (const spec of SEED_USERS) {
      console.log(`  - [${spec.role}] ${spec.email.toLowerCase()}`);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

runSeed()
  .then(() => {
    console.log('\nDatabase seed completed successfully.');
  })
  .catch((error: unknown) => {
    console.error('Database seed failed:', error);
    process.exit(1);
  });
