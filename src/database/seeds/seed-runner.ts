/* eslint-disable max-lines */
import { SEED_LISTINGS } from './seed-listings';

/**
 * Idempotent seed. Every statement is keyed on a natural key (email, slug,
 * name, note) and inserts only what is missing, so the seed can run on every
 * deploy. Existing rows are left as they are, except that the three demo
 * logins always get their demo password back (they are printed on the login
 * page) and team roles/verification status stay synced.
 *
 * No real personal data: the demo people are invented; the team members are
 * the project's own authors (revision item 19). License numbers, TINs and
 * documents are fake placeholders ("seed/..." files have no real upload).
 */

export type SeedQuery = (sql: string, params?: unknown[]) => Promise<unknown>;
export type SeedHash = (password: string) => Promise<string>;

type RoleName = 'admin' | 'agent' | 'client';

interface SeedPerson {
  firstName: string;
  lastName: string;
  email: string;
  role: RoleName;
  phone?: string;
  password?: string;
  /** Demo logins shown on the login page: password reset on every seed run. */
  demo?: boolean;
  status?: 'active' | 'pending';
  title?: string;
  about?: string;
  credential?: {
    prcLicenseNo: string;
    licenseType: 'Real Estate Broker' | 'Salesperson';
    expiryDate: string;
    years: number;
    areas: string;
    broker?: string;
    status: 'pending_review' | 'verified' | 'rejected';
    rejectionReason?: string;
  };
  buyerCheck?: {
    status: 'pending_review' | 'verified' | 'rejected';
    idType: string;
    last4: string;
  };
}

// ---------------------------------------------------------------------------
// TEAM (3 verified agents + 1 admin).
// To make a different team member the admin, set their role to 'admin' and
// remove their `credential` block; their listings automatically transfer to
// John Mark Lugsanay so all 18 listings remain under our 3 team agents.
// ---------------------------------------------------------------------------
export const TEAM: SeedPerson[] = [
  {
    firstName: 'Anthony',
    lastName: 'Adlawon',
    email: 'anthony.adlawon@bahayhub.test',
    role: 'agent',
    phone: '09171230001',
    credential: {
      prcLicenseNo: '0031207',
      licenseType: 'Real Estate Broker',
      expiryDate: '2028-03-31',
      years: 8,
      areas: 'Libertad, Villa Kananga, Baan Riverside',
      status: 'verified',
    },
  },
  {
    firstName: 'Daniel',
    lastName: 'Bantillo',
    email: 'daniel.bantillo@bahayhub.test',
    role: 'agent',
    phone: '09171230002',
    credential: {
      prcLicenseNo: '0025561',
      licenseType: 'Real Estate Broker',
      expiryDate: '2028-01-31',
      years: 7,
      areas: 'Baan Riverside, J.C. Aquino Avenue, Bancasi',
      status: 'verified',
    },
  },
  {
    firstName: 'Ace Nathaniel',
    lastName: 'Magbanua',
    email: 'ace.magbanua@bahayhub.test',
    role: 'admin',
    phone: '09171230003',
  },
  {
    firstName: 'John Mark',
    lastName: 'Lugsanay',
    email: 'johnmark.lugsanay@bahayhub.test',
    role: 'agent',
    phone: '09171230004',
    credential: {
      prcLicenseNo: '0033964',
      licenseType: 'Salesperson',
      expiryDate: '2027-06-30',
      years: 3,
      areas: 'Ampayon, Taguibo, Langihan',
      broker: 'Anthony Adlawon',
      status: 'verified',
    },
  },
];

/** Demo logins (item 20) and invented demo people. */
export const DEMO_PEOPLE: SeedPerson[] = [
  {
    firstName: 'Maria',
    lastName: 'Santos',
    email: 'client@bahayhub.test',
    role: 'client',
    password: 'client123',
    demo: true,
    phone: '09171234567',
    buyerCheck: {
      status: 'verified',
      idType: 'PhilSys National ID',
      last4: '4821',
    },
  },
  {
    firstName: 'Rica',
    lastName: 'Santos',
    email: 'agent@bahayhub.test',
    role: 'agent',
    password: 'agent123',
    demo: true,
    phone: '09179990001',
    credential: {
      prcLicenseNo: '0019442',
      licenseType: 'Real Estate Broker',
      expiryDate: '2027-08-31',
      years: 9,
      areas: 'Libertad, Villa Kananga, Doongan',
      status: 'verified',
    },
  },
  {
    firstName: 'Andrea',
    lastName: 'Villamor',
    email: 'admin@bahayhub.test',
    role: 'admin',
    password: 'admin123',
    demo: true,
  },
  {
    firstName: 'Leo',
    lastName: 'Ocampo',
    email: 'leo.ocampo@bahayhub.test',
    role: 'agent',
    credential: {
      prcLicenseNo: '0021877',
      licenseType: 'Salesperson',
      expiryDate: '2027-03-31',
      years: 4,
      areas: 'J.C. Aquino Avenue, Ampayon',
      broker: 'Rica Santos',
      status: 'verified',
    },
  },
  {
    firstName: 'Jon',
    lastName: 'Pelayo',
    email: 'jon.pelayo@bahayhub.test',
    role: 'agent',
    status: 'pending',
    credential: {
      prcLicenseNo: '0023310',
      licenseType: 'Salesperson',
      expiryDate: '2027-12-31',
      years: 6,
      areas: 'Bancasi, Ambago',
      broker: 'Rica Santos',
      status: 'rejected',
      rejectionReason: 'ID photo is blurry. Please upload a clearer copy.',
    },
  },
  {
    firstName: 'Kristine',
    lastName: 'Lao',
    email: 'kristine.lao@bahayhub.test',
    role: 'agent',
    status: 'pending',
    credential: {
      prcLicenseNo: '0034105',
      licenseType: 'Real Estate Broker',
      expiryDate: '2028-06-30',
      years: 5,
      areas: 'Libertad, Ambago',
      status: 'pending_review',
    },
  },
  {
    firstName: 'Carlo',
    lastName: 'Mendoza',
    email: 'carlo.mendoza@bahayhub.test',
    role: 'client',
    phone: '09175550002',
    buyerCheck: {
      status: 'pending_review',
      idType: "Driver's license",
      last4: '7713',
    },
  },
  {
    firstName: 'Joel',
    lastName: 'Paredes',
    email: 'joel.paredes@bahayhub.test',
    role: 'client',
    phone: '09175550003',
    buyerCheck: { status: 'verified', idType: 'Passport', last4: '0932' },
  },
];

const PROPERTY_TYPES: Array<[string, string]> = [
  ['house-lot', 'House & Lot'],
  ['condominium', 'Condominium Suite'],
  ['townhouse', 'Townhouse / Duplex'],
  ['commercial', 'Commercial / Office'],
  ['vacant-lot', 'Vacant Lot'],
  ['apartment', 'Apartment'],
];

const AMENITY_ICONS: Record<string, string> = {
  Parking: 'car',
  'Wi-Fi ready': 'wifi',
  Pool: 'waves',
  Garden: 'trees',
  'Garden view': 'trees',
  Furnished: 'sofa',
  'Fully furnished': 'sofa',
  'Pet friendly': 'paw-print',
  Garage: 'car',
  Carport: 'car',
  Elevator: 'arrow-up-down',
  'Gym access': 'dumbbell',
  'Loading bay': 'truck',
  'Truck access': 'truck',
  'City view': 'building',
  Balcony: 'sun',
  Riverfront: 'waves',
  'Smart Home': 'cpu',
  Storage: 'box',
};

const DEVELOPMENTS = [
  {
    slug: 'baan-riverside-residences',
    name: 'Baan Riverside Residences',
    developer: 'Mindanao Homes Corp.',
    projectType: 'Master-planned subdivision',
    stage: 'pre_selling',
    priceFrom: 3200000,
    units: 240,
    phase: 'Phase 2 · Pre-selling',
    completion: 'Q4 2026',
    highlights:
      'Guarded entrance, Clubhouse and pool, Green parks, Underground drainage',
    description:
      'A master-planned riverside community offering 240 lots and house-and-lot packages. Phase 1 is sold out; Phase 2 is open for reservation.',
    image:
      'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1000&q=80&fm=jpg',
    featured: true,
    street: 'Baan Riverside',
    barangay: 'Baan Riverside Pob.',
    locality: 'Baan Riverside',
  },
  {
    slug: 'j-c-aquino-executive-lofts',
    name: 'J.C. Aquino Executive Lofts',
    developer: 'Northgate Realty',
    projectType: 'Mid-rise condominium',
    stage: 'ready_for_occupancy',
    priceFrom: 2800000,
    units: 120,
    phase: 'Phase 1 · Turnover',
    completion: 'Ready now',
    highlights: '24/7 CCTV, Rooftop lounge, Backup generator, Smart door locks',
    description:
      "Butuan's first mid-rise executive lofts on the city's commercial corridor. Studio to 2-bedroom units, fully fitted.",
    image:
      'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1000&q=80&fm=jpg',
    featured: false,
    street: 'J.C. Aquino Avenue',
    barangay: null,
    locality: 'J.C. Aquino Avenue',
  },
  {
    slug: 'villa-kananga-heights',
    name: 'Villa Kananga Heights',
    developer: 'SunEast Properties',
    projectType: 'Affordable subdivision',
    stage: 'pre_selling',
    priceFrom: 1100000,
    units: 380,
    phase: 'Phase 3 · Open lots',
    completion: 'Q2 2027',
    highlights:
      "Concrete road network, Solar street lights, Children's playground, Community hall",
    description:
      'Affordable house-and-lot packages in one of Butuan’s fastest-growing residential zones. Built for first-time owners and OFW investors.',
    image:
      'https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1000&q=80&fm=jpg',
    featured: false,
    street: 'Villa Kananga',
    barangay: 'Villa Kananga',
    locality: 'Villa Kananga',
  },
];

/** Two extra listings that wait in the admin review queue (item 17). */
const REVIEW_QUEUE_LISTINGS = [
  {
    slug: 'libertad-draft-2br-townhouse',
    title: 'Libertad 2BR Townhouse near Robinsons',
    agentEmail: 'johnmark.lugsanay@bahayhub.test',
    typeKey: 'townhouse',
    listingType: 'sale',
    price: 4200000,
    locality: 'Libertad',
    barangay: 'Libertad',
    bedrooms: 2,
    bathrooms: 1,
    floor: 64,
    stage: 'pre_selling',
    moderation: 'awaiting_review',
    note: null as string | null,
    description:
      'Two-storey townhouse a short ride from the Libertad commercial strip. Sample listing waiting for admin review.',
  },
  {
    slug: 'ambago-1br-apartment-for-rent',
    title: 'Ambago 1BR Apartment for Rent',
    agentEmail: 'anthony.adlawon@bahayhub.test',
    typeKey: 'condominium',
    listingType: 'rent',
    price: 12000,
    locality: 'Ambago',
    barangay: 'Ambago',
    bedrooms: 1,
    bathrooms: 1,
    floor: 30,
    stage: 'resale',
    moderation: 'needs_revision',
    note: 'Please add photos of the kitchen and bathroom.',
    description:
      'Compact one-bedroom unit near the Ambago school zone. Sample listing returned for revision.',
  },
];

const DOC_KINDS = ['license', 'gov_id', 'resume', 'nbi', 'photo', 'ptr'];

// Daniel Bantillo holds PAY-0003, PAY-0006, PAY-0009 (₱493k earned, ₱520k pending, ₱4.75M paid sales, 3 deals).
const PAYMENTS: Array<
  [
    string,
    string,
    'sale' | 'rent',
    string,
    string,
    string,
    number,
    'pending' | 'paid' | 'refunded',
    string,
    number?,
    number?,
  ]
> = [
  [
    'PAY-0003',
    '2026-10-30',
    'sale',
    'K. Uy',
    'House and Lot',
    'Libertad',
    4750000,
    'paid',
    'daniel.bantillo@bahayhub.test',
  ],
  [
    'PAY-0004',
    '2026-11-02',
    'sale',
    'S. Bacalso',
    'Lot',
    'Ampayon',
    1900000,
    'refunded',
    'johnmark.lugsanay@bahayhub.test',
  ],
  [
    'PAY-0005',
    '2026-11-04',
    'sale',
    'Pelayo Trading',
    'Commercial',
    'Bancasi',
    12500000,
    'paid',
    'anthony.adlawon@bahayhub.test',
  ],
  [
    'PAY-0006',
    '2026-11-06',
    'sale',
    'J. Tan',
    'Townhouse',
    'Baan Riverside',
    5200000,
    'pending',
    'daniel.bantillo@bahayhub.test',
  ],
  [
    'PAY-0007',
    '2026-11-08',
    'sale',
    'A. Quimpo',
    'Condo Suite',
    'J.C. Aquino Avenue',
    3850000,
    'paid',
    'johnmark.lugsanay@bahayhub.test',
  ],
  [
    'PAY-0008',
    '2026-11-10',
    'sale',
    'M. Dela Cruz',
    'House and Lot',
    'Villa Kananga',
    6400000,
    'paid',
    'anthony.adlawon@bahayhub.test',
  ],
  [
    'PAY-0009',
    '2026-11-09',
    'rent',
    'C. Magallanes',
    'Apartment',
    'Libertad',
    180000,
    'paid',
    'daniel.bantillo@bahayhub.test',
    15000,
    12,
  ],
  [
    'PAY-0010',
    '2026-11-11',
    'rent',
    'R. Villanueva',
    'Condo Suite',
    'J.C. Aquino Avenue',
    528000,
    'pending',
    'johnmark.lugsanay@bahayhub.test',
    22000,
    24,
  ],
];

const REVIEWS: Array<[string, string, number, string, string, string]> = [
  [
    'agent@bahayhub.test',
    'Marites D.',
    5,
    '2026-11-02',
    'Bought a house and lot',
    'Rica walked us through every document for our Villa Kananga house. She answered messages even late at night and got the Pag-IBIG papers moving fast.',
  ],
  [
    'agent@bahayhub.test',
    'Joel P.',
    5,
    '2026-10-21',
    'Rented an apartment',
    'Very honest about the unit. She told us upfront about the water pressure and had the owner fix it before we moved in.',
  ],
  [
    'agent@bahayhub.test',
    'Liza M.',
    4,
    '2026-09-30',
    'Viewing only',
    'Professional and on time for the viewing. Would have liked a few more options in our budget, but no pressure at all.',
  ],
  [
    'anthony.adlawon@bahayhub.test',
    'Ramon T.',
    5,
    '2026-11-05',
    'Bought a condo',
    'Knows Libertad and Baan Riverside very well. Compared three units for us side by side and negotiated the HOA dues down.',
  ],
  [
    'anthony.adlawon@bahayhub.test',
    'Grace A.',
    5,
    '2026-10-15',
    'Bought a house and lot',
    'Smooth from reservation to turnover. Clear explanations of the contract to sell, which really helped as first-time buyers.',
  ],
  [
    'anthony.adlawon@bahayhub.test',
    'Dennis O.',
    4,
    '2026-09-12',
    'Viewing only',
    'Quick to schedule viewings and very patient with our questions.',
  ],
  [
    'johnmark.lugsanay@bahayhub.test',
    'Kristine L.',
    5,
    '2026-10-28',
    'Leased an office',
    'Found us an office on J.C. Aquino within a week. He handled the lease terms with the owner and explained the permits we needed.',
  ],
  [
    'johnmark.lugsanay@bahayhub.test',
    'Paolo S.',
    4,
    '2026-09-18',
    'Rented a warehouse',
    'Good knowledge of Bancasi and the airport area. Responsive on messages.',
  ],
  [
    'johnmark.lugsanay@bahayhub.test',
    'Annie B.',
    5,
    '2026-10-09',
    'Bought a lot',
    'Very helpful for our lot in Ampayon. He even went with us to check the boundaries and the title at the Registry of Deeds.',
  ],
  [
    'leo.ocampo@bahayhub.test',
    'Mark V.',
    4,
    '2026-10-02',
    'Bought a condo',
    'Straightforward and quick. The condo on J.C. Aquino was exactly as described.',
  ],
  [
    'daniel.bantillo@bahayhub.test',
    'Cherry N.',
    5,
    '2026-08-25',
    'Viewing only',
    'Showed us around Baan Riverside and explained the flood history of each street. Very trustworthy.',
  ],
  [
    'daniel.bantillo@bahayhub.test',
    'Erwin G.',
    5,
    '2026-10-30',
    'Bought a house and lot',
    'Handled our Libertad purchase cleanly from viewing to deed of sale.',
  ],
];

const userId = (emailParam: string): string =>
  `(SELECT "id" FROM "users" WHERE "email" = ${emailParam})`;
const propertyId = (slugParam: string): string =>
  `(SELECT "id" FROM "properties" WHERE "slug" = ${slugParam})`;

export async function runSeed(
  query: SeedQuery,
  hash: SeedHash,
  log: (message: string) => void = () => undefined,
  defaultPassword = 'bahayhub123',
): Promise<void> {
  // -------------------------------------------------- lookups and catalogs
  await query(
    `INSERT INTO "roles" ("name", "description") VALUES
       ('admin', 'Platform administrator'),
       ('agent', 'Verified real estate agent'),
       ('client', 'Registered property seeker')
     ON CONFLICT ("name") DO NOTHING`,
  );

  for (const [key, name] of PROPERTY_TYPES) {
    await query(
      `INSERT INTO "property_types" ("name", "key") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "name" = EXCLUDED."name"`,
      [name, key],
    );
  }

  const amenityNames = Array.from(
    new Set([
      '24/7 Security',
      'Near School',
      ...SEED_LISTINGS.flatMap((listing) => listing.amenities),
    ]),
  );
  for (const name of amenityNames) {
    await query(
      `INSERT INTO "amenities" ("name", "icon") VALUES ($1, $2) ON CONFLICT ("name") DO NOTHING`,
      [name, AMENITY_ICONS[name] ?? null],
    );
  }
  log(
    `catalogs: ${PROPERTY_TYPES.length} types, ${amenityNames.length} amenities`,
  );

  // ------------------------------------------------------------------ people
  const people = [...DEMO_PEOPLE, ...TEAM];
  for (const person of people) {
    const passwordHash = await hash(person.password ?? defaultPassword);
    const verified =
      person.role === 'agent' && person.credential?.status === 'verified';
    await query(
      `INSERT INTO "users"
         ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status", "verified_at")
       VALUES ((SELECT "id" FROM "roles" WHERE "name" = $1), $2, $3, $4, $5, $6, $7::user_status,
               CASE WHEN $8::boolean THEN now() ELSE NULL END)
       ON CONFLICT ("email") DO UPDATE SET
         "role_id" = EXCLUDED."role_id",
         "first_name" = EXCLUDED."first_name",
         "last_name" = EXCLUDED."last_name",
         "password_hash" = CASE WHEN $9::boolean THEN EXCLUDED."password_hash" ELSE "users"."password_hash" END,
         "status" = CASE WHEN $9::boolean OR $8::boolean THEN 'active'::user_status ELSE "users"."status" END,
         "verified_at" = CASE WHEN $8::boolean THEN COALESCE("users"."verified_at", now()) ELSE "users"."verified_at" END,
         "deleted_at" = CASE WHEN $9::boolean THEN NULL ELSE "users"."deleted_at" END`,
      [
        person.role,
        person.firstName,
        person.lastName,
        person.email,
        passwordHash,
        person.phone ?? null,
        person.status ?? 'active',
        verified,
        person.demo === true,
      ],
    );

    if (person.role === 'agent' && person.credential) {
      const c = person.credential;
      await query(
        `INSERT INTO "agent_credentials"
           ("user_id", "prc_license_no", "license_type", "expiry_date", "years_experience",
            "areas_served", "supervising_broker", "tin", "status", "rejection_reason",
            "reviewed_by", "reviewed_at", "consent_at")
         SELECT u."id", $2, $3, $4::date, $5::smallint, $6, $7, '123456789', $8::review_status, $9,
                CASE WHEN $8::review_status = 'pending_review' THEN NULL ELSE ${userId("'admin@bahayhub.test'")} END,
                CASE WHEN $8::review_status = 'pending_review' THEN NULL ELSE now() END,
                now()
           FROM "users" u WHERE u."email" = $1
         ON CONFLICT ("user_id") DO UPDATE SET
           "status" = EXCLUDED."status",
           "reviewed_by" = EXCLUDED."reviewed_by",
           "reviewed_at" = EXCLUDED."reviewed_at"`,
        [
          person.email,
          c.prcLicenseNo,
          c.licenseType,
          c.expiryDate,
          c.years,
          c.areas,
          c.broker ?? null,
          c.status,
          c.rejectionReason ?? null,
        ],
      );
      await query(
        `INSERT INTO "agent_documents"
           ("credential_id", "kind", "file_public_id", "file_name", "mime_type", "size_bytes", "status")
         SELECT c."id", k."kind", 'seed/' || k."kind", k."kind" || '.pdf', 'application/pdf', 1024,
                (CASE c."status" WHEN 'verified' THEN 'approved' ELSE 'pending' END)::document_status
           FROM "agent_credentials" c
           JOIN "users" u ON u."id" = c."user_id"
          CROSS JOIN unnest($2::text[]) AS k("kind")
          WHERE u."email" = $1
         ON CONFLICT ("credential_id", "kind") DO UPDATE SET
           "status" = EXCLUDED."status"`,
        [person.email, DOC_KINDS],
      );
    }

    if (person.buyerCheck) {
      const b = person.buyerCheck;
      await query(
        `INSERT INTO "buyer_id_checks"
           ("user_id", "phone", "id_type", "id_last4", "file_public_id", "file_name", "mime_type",
            "size_bytes", "status", "reviewed_by", "reviewed_at", "consent_at")
         SELECT u."id", COALESCE(u."phone", '09170000000'), $2, $3, 'seed/id_photo', 'id-front.jpg',
                'image/jpeg', 2048, $4::review_status,
                CASE WHEN $4::review_status = 'pending_review' THEN NULL ELSE ${userId("'admin@bahayhub.test'")} END,
                CASE WHEN $4::review_status = 'pending_review' THEN NULL ELSE now() END,
                now()
           FROM "users" u WHERE u."email" = $1
         ON CONFLICT ("user_id") DO NOTHING`,
        [person.email, b.idType, b.last4, b.status],
      );
    }
  }
  log(
    `people: ${people.length} accounts (3 demo logins, ${TEAM.length} team members)`,
  );

  // ------------------------------------------------------------ developments
  for (const d of DEVELOPMENTS) {
    await query(
      `WITH existing AS (SELECT "id" FROM "developments" WHERE "slug" = $1),
            new_address AS (
              INSERT INTO "addresses" ("street", "barangay", "locality")
              SELECT $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM existing)
              RETURNING "id"
            )
       INSERT INTO "developments"
         ("slug", "name", "developer_name", "project_type", "stage", "price_from", "units_total",
          "phase_label", "completion_label", "highlights", "description", "image_url", "featured", "address_id")
       SELECT $1, $5, $6, $7, $8::turnover_stage, $9::numeric, $10::int, $11, $12, $13, $14, $15, $16::boolean,
              (SELECT "id" FROM new_address)
        WHERE EXISTS (SELECT 1 FROM new_address)`,
      [
        d.slug,
        d.street,
        d.barangay,
        d.locality,
        d.name,
        d.developer,
        d.projectType,
        d.stage,
        d.priceFrom,
        d.units,
        d.phase,
        d.completion,
        d.highlights,
        d.description,
        d.image,
        d.featured,
      ],
    );
  }
  log(`developments: ${DEVELOPMENTS.length}`);

  // ---------------------------------------------------------------- listings
  const fallbackTeamAgent =
    TEAM.find((member) => member.role === 'agent')?.email ??
    'agent@bahayhub.test';
  const agentEmailByName = new Map<string, string>();
  for (const person of people) {
    agentEmailByName.set(
      `${person.firstName} ${person.lastName}`,
      person.role === 'agent' ? person.email : fallbackTeamAgent,
    );
  }

  for (const listing of SEED_LISTINGS) {
    const agentEmail =
      agentEmailByName.get(listing.agentName) ?? fallbackTeamAgent;
    await query(
      `WITH existing AS (SELECT "id" FROM "properties" WHERE "slug" = $1),
            new_address AS (
              INSERT INTO "addresses" ("street", "barangay", "locality")
              SELECT $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM existing)
              RETURNING "id"
            )
       INSERT INTO "properties"
         ("agent_id", "type_id", "address_id", "title", "slug", "description", "price", "listing_type",
          "status", "is_new_development", "development_id", "turnover_stage", "hoa_dues_per_sqm",
          "tagline", "badge", "moderation_status", "reviewed_at", "bedrooms", "bathrooms",
          "floor_area_sqm", "lot_area_sqm")
       SELECT ${userId('$5')}, (SELECT "id" FROM "property_types" WHERE "key" = $6),
              (SELECT "id" FROM new_address), $7, $1, $8, $9::numeric, $10::listing_type,
              $11::property_status, $12::boolean, (SELECT "id" FROM "developments" WHERE "slug" = $13),
              $14::turnover_stage, $15::numeric, $16, $17, 'published', now(), $18::int, $19::numeric,
              $20::numeric, $21::numeric
        WHERE EXISTS (SELECT 1 FROM new_address)`,
      [
        listing.slug,
        listing.locality,
        listing.barangay,
        listing.locality,
        agentEmail,
        listing.typeKey,
        listing.title,
        listing.description,
        listing.price,
        listing.listingType,
        listing.status,
        listing.isNewDevelopment,
        listing.developmentSlug,
        listing.turnoverStage,
        listing.hoaDuesPerSqm,
        listing.tagline,
        listing.badge,
        listing.bedrooms,
        listing.bathrooms,
        listing.floorAreaSqm,
        listing.lotAreaSqm,
      ],
    );
    await query(
      `INSERT INTO "property_amenities" ("property_id", "amenity_id")
       SELECT p."id", a."id" FROM "properties" p JOIN "amenities" a ON a."name" = ANY($2::text[])
        WHERE p."slug" = $1
       ON CONFLICT DO NOTHING`,
      [listing.slug, listing.amenities],
    );
    await query(
      `INSERT INTO "property_images" ("property_id", "image_url", "caption", "is_primary", "sort_order")
       SELECT p."id", x."url", 'Placeholder photo (Unsplash)', x."ord" = 1, (x."ord" - 1)::int
         FROM "properties" p CROSS JOIN unnest($2::text[]) WITH ORDINALITY AS x("url", "ord")
        WHERE p."slug" = $1
          AND NOT EXISTS (SELECT 1 FROM "property_images" i WHERE i."property_id" = p."id")`,
      [listing.slug, listing.images],
    );
  }

  // Ensure each of the 3 team agents owns dedicated listings for workspace metrics
  const teamPropertyAssignments: Array<[string, string]> = [
    ['uptown-butuan-2br-condominium', 'daniel.bantillo@bahayhub.test'],
    ['libertad-corner-townhouse', 'daniel.bantillo@bahayhub.test'],
    ['villa-kananga-fatima-house', 'daniel.bantillo@bahayhub.test'],
    ['modern-tropical-house-with-pool', 'anthony.adlawon@bahayhub.test'],
    ['jc-aquino-commercial-building', 'anthony.adlawon@bahayhub.test'],
    ['agao-townhouse-duplex', 'anthony.adlawon@bahayhub.test'],
    ['ampayon-pre-selling-house-and-lot', 'johnmark.lugsanay@bahayhub.test'],
    ['doongan-warehouse-lot', 'johnmark.lugsanay@bahayhub.test'],
    ['ong-yiu-office-floor', 'johnmark.lugsanay@bahayhub.test'],
    ['bancasi-city-view-studio', 'johnmark.lugsanay@bahayhub.test'],
    ['taguibo-starter-rowhouse', 'johnmark.lugsanay@bahayhub.test'],
  ];
  for (const [slug, ownerEmail] of teamPropertyAssignments) {
    await query(
      `UPDATE "properties"
          SET "agent_id" = ${userId('$2')}
        WHERE "slug" = $1
          AND ${userId('$2')} IS NOT NULL`,
      [slug, ownerEmail],
    );
  }

  for (const listing of REVIEW_QUEUE_LISTINGS) {
    await query(
      `WITH existing AS (SELECT "id" FROM "properties" WHERE "slug" = $1),
            new_address AS (
              INSERT INTO "addresses" ("street", "barangay", "locality")
              SELECT $2, $3, $2 WHERE NOT EXISTS (SELECT 1 FROM existing)
              RETURNING "id"
            )
       INSERT INTO "properties"
         ("agent_id", "type_id", "address_id", "title", "slug", "description", "price", "listing_type",
          "status", "turnover_stage", "moderation_status", "moderation_note", "bedrooms", "bathrooms",
          "floor_area_sqm")
       SELECT ${userId('$4')}, (SELECT "id" FROM "property_types" WHERE "key" = $5),
              (SELECT "id" FROM new_address), $6, $1, $7, $8::numeric, $9::listing_type, 'available',
              $10::turnover_stage, $11::listing_moderation_status, $12, $13::int, $14::numeric, $15::numeric
        WHERE EXISTS (SELECT 1 FROM new_address)`,
      [
        listing.slug,
        listing.locality,
        listing.barangay,
        listing.agentEmail,
        listing.typeKey,
        listing.title,
        listing.description,
        listing.price,
        listing.listingType,
        listing.stage,
        listing.moderation,
        listing.note,
        listing.bedrooms,
        listing.bathrooms,
        listing.floor,
      ],
    );
  }
  log(
    `listings: ${SEED_LISTINGS.length} published + ${REVIEW_QUEUE_LISTINGS.length} in review`,
  );

  // ------------------------------------------------------------ activity rows
  const viewing = (days: number, hhmm: string): string =>
    `((date_trunc('day', now() AT TIME ZONE 'Asia/Manila') + interval '${days} days' + time '${hhmm}') AT TIME ZONE 'Asia/Manila')`;

  const appointments: Array<[string, string, number, string, number, string]> =
    [
      [
        'client@bahayhub.test',
        'uptown-butuan-2br-condominium',
        1,
        viewing(3, '10:00'),
        0,
        '[demo] Saturday morning works for me.',
      ],
      [
        'carlo.mendoza@bahayhub.test',
        'modern-tropical-house-with-pool',
        1,
        viewing(4, '14:30'),
        0,
        '[demo] Please bring the floor plan.',
      ],
      [
        'joel.paredes@bahayhub.test',
        'ampayon-pre-selling-house-and-lot',
        1,
        viewing(2, '09:30'),
        0,
        '[demo] Morning site visit at Ampayon.',
      ],
      [
        'joel.paredes@bahayhub.test',
        'bancasi-city-view-studio',
        4,
        viewing(-5, '09:00'),
        0,
        '[demo] Viewed with my sister.',
      ],
      [
        'client@bahayhub.test',
        'ampayon-pre-selling-house-and-lot',
        3,
        viewing(-2, '15:00'),
        0,
        '[demo] Cancelled, schedule conflict.',
      ],
    ];
  for (const [email, slug, statusId, at, , notes] of appointments) {
    await query(
      `INSERT INTO "appointments" ("property_id", "client_id", "status_id", "scheduled_at", "notes")
       SELECT ${propertyId('$2')}, ${userId('$1')}, $3::bigint, ${at}, $4
        WHERE NOT EXISTS (SELECT 1 FROM "appointments" WHERE "notes" = $4)
       ON CONFLICT DO NOTHING`,
      [email, slug, statusId, notes],
    );
  }

  const inquiries: Array<
    [string, string, string, string, string, string | null, string]
  > = [
    [
      'client@bahayhub.test',
      'uptown-butuan-2br-condominium',
      'Hi! Is the 2BR unit still available this weekend?',
      'replied',
      'tour_scheduled',
      'daniel.bantillo@bahayhub.test',
      'normal',
    ],
    [
      'carlo.mendoza@bahayhub.test',
      'libertad-corner-townhouse',
      'Good day! Is the Libertad corner townhouse open for Pag-IBIG financing?',
      'new',
      'assigned',
      'daniel.bantillo@bahayhub.test',
      'high',
    ],
    [
      'carlo.mendoza@bahayhub.test',
      'doongan-warehouse-lot',
      'Good day. Can the warehouse lot be leased instead of sold?',
      'new',
      'assigned',
      'johnmark.lugsanay@bahayhub.test',
      'high',
    ],
    [
      'joel.paredes@bahayhub.test',
      'ong-yiu-office-floor',
      'Is the office floor available for a 2-year lease starting January?',
      'read',
      'assigned',
      'johnmark.lugsanay@bahayhub.test',
      'normal',
    ],
    [
      'client@bahayhub.test',
      'modern-tropical-house-with-pool',
      'Does the price include the furniture and the pool equipment?',
      'new',
      'assigned',
      'anthony.adlawon@bahayhub.test',
      'urgent',
    ],
  ];
  for (const [
    email,
    slug,
    message,
    status,
    routing,
    assignee,
    priority,
  ] of inquiries) {
    await query(
      `INSERT INTO "inquiries" ("property_id", "client_id", "message", "status", "routing_status", "assigned_agent_id", "priority")
       SELECT ${propertyId('$2')}, ${userId('$1')}, $3, $4::inquiry_status, $5,
              (SELECT "id" FROM "users" WHERE "email" = $6), $7
        WHERE NOT EXISTS (SELECT 1 FROM "inquiries" WHERE "message" = $3)`,
      [email, slug, message, status, routing, assignee, priority],
    );
  }
  await query(
    `INSERT INTO "inquiry_messages" ("inquiry_id", "sender_id", "message")
     SELECT i."id", p."agent_id", 'Hello! Yes, it is. Would Saturday work for a viewing?'
       FROM "inquiries" i JOIN "properties" p ON p."id" = i."property_id"
      WHERE i."message" = 'Hi! Is the 2BR unit still available this weekend?'
        AND NOT EXISTS (SELECT 1 FROM "inquiry_messages" m WHERE m."inquiry_id" = i."id")`,
  );

  // Reservation requests: two pending, one confirmed (its listing is reserved),
  // one declined, one cancelled, one expired (item 14). No payment data.
  const reservations: Array<{
    email: string;
    slug: string;
    status: string;
    note: string;
    createdDaysAgo: number;
    decided: boolean;
    decisionNote?: string;
  }> = [
    {
      email: 'client@bahayhub.test',
      slug: 'uptown-butuan-2br-condominium',
      status: 'pending',
      note: '[demo] I would like to reserve this unit.',
      createdDaysAgo: 0,
      decided: false,
    },
    {
      email: 'carlo.mendoza@bahayhub.test',
      slug: 'libertad-corner-townhouse',
      status: 'pending',
      note: '[demo] Reserving while my Pag-IBIG loan is processed.',
      createdDaysAgo: 1,
      decided: false,
    },
    {
      email: 'joel.paredes@bahayhub.test',
      slug: 'bancasi-city-view-studio',
      status: 'confirmed',
      note: '[demo] Please hold the studio for me.',
      createdDaysAgo: 2,
      decided: true,
      decisionNote: 'Held for 30 days; bring two valid IDs.',
    },
    {
      email: 'carlo.mendoza@bahayhub.test',
      slug: 'agao-townhouse-duplex',
      status: 'declined',
      note: '[demo] Can I reserve without a viewing?',
      createdDaysAgo: 3,
      decided: true,
      decisionNote: 'Please book a viewing first.',
    },
    {
      email: 'client@bahayhub.test',
      slug: 'villa-kananga-fatima-house',
      status: 'cancelled',
      note: '[demo] Reserve for my parents.',
      createdDaysAgo: 4,
      decided: false,
    },
    {
      email: 'joel.paredes@bahayhub.test',
      slug: 'taguibo-starter-rowhouse',
      status: 'expired',
      note: '[demo] Interested in the corner unit.',
      createdDaysAgo: 6,
      decided: false,
    },
  ];
  for (const r of reservations) {
    const created = `now() - interval '${r.createdDaysAgo} days'`;
    await query(
      `INSERT INTO "reservations_logs"
         ("client_id", "property_id", "status", "note", "decided_by", "decided_at", "decision_note",
          "expires_at", "created_at", "updated_at")
       SELECT ${userId('$1')}, p."id", $3::reservation_status, $4::text,
              CASE WHEN $5::boolean THEN p."agent_id" END,
              CASE WHEN $5::boolean THEN ${created} + interval '6 hours' END,
              $6, ${created} + interval '3 days', ${created}, ${created}
         FROM "properties" p
        WHERE p."slug" = $2
          AND NOT EXISTS (SELECT 1 FROM "reservations_logs" WHERE "note" = $4::text)
       ON CONFLICT DO NOTHING`,
      [r.email, r.slug, r.status, r.note, r.decided, r.decisionNote ?? null],
    );
  }

  const offers: Array<
    [string, string, number, string, string | null, number | null]
  > = [
    [
      'client@bahayhub.test',
      'villa-kananga-fatima-house',
      10500000,
      'pending',
      'Pag-IBIG financing, 20% down payment',
      null,
    ],
    [
      'joel.paredes@bahayhub.test',
      'modern-tropical-house-with-pool',
      14800000,
      'pending',
      'Bank financing, 30% down payment',
      null,
    ],
    [
      'client@bahayhub.test',
      'ampayon-pre-selling-house-and-lot',
      3450000,
      'pending',
      'Spot down payment with Pag-IBIG balance',
      null,
    ],
    [
      'carlo.mendoza@bahayhub.test',
      'jc-aquino-commercial-building',
      22000000,
      'countered',
      'Bank financing',
      23200000,
    ],
    [
      'joel.paredes@bahayhub.test',
      'agao-townhouse-duplex',
      6100000,
      'declined',
      'Cash, closing within 60 days',
      null,
    ],
  ];
  for (const [email, slug, amount, status, terms, counter] of offers) {
    await query(
      `INSERT INTO "offers" ("property_id", "buyer_id", "offered_amount", "counter_amount", "terms", "status", "decided_at")
       SELECT ${propertyId('$2')}, ${userId('$1')}, $3::numeric, $6::numeric, $5, $4::offer_status,
              CASE WHEN $4::offer_status IN ('accepted', 'declined') THEN now() END
        WHERE NOT EXISTS (
          SELECT 1 FROM "offers" o WHERE o."buyer_id" = ${userId('$1')} AND o."property_id" = ${propertyId('$2')}
        )
       ON CONFLICT DO NOTHING`,
      [email, slug, amount, status, terms, counter],
    );
  }

  for (const [
    ref,
    date,
    type,
    client,
    title,
    location,
    amount,
    status,
    agentEmail,
    rent,
    months,
  ] of PAYMENTS) {
    await query(
      `INSERT INTO "payment_records"
         ("reference", "record_date", "deal_type", "client_name", "property_title", "location", "agent_id",
          "amount", "monthly_rent", "lease_months", "commission", "status", "is_demo", "recorded_by")
       SELECT $1, $2::date, $3::deal_type, $4, $5, $6, ${userId('$9')}, $7::numeric, $10::numeric, $11::smallint,
              round($7::numeric * 0.10, 2), $8::payment_record_status, true, ${userId("'ace.magbanua@bahayhub.test'")}
        WHERE ${userId('$9')} IS NOT NULL
       ON CONFLICT ("reference") DO NOTHING`,
      [
        ref,
        date,
        type,
        client,
        title,
        location,
        amount,
        status,
        agentEmail,
        rent ?? null,
        months ?? null,
      ],
    );
  }

  for (const [agentEmail, author, rating, date, deal, text] of REVIEWS) {
    await query(
      `INSERT INTO "agent_reviews" ("agent_id", "author_id", "author_label", "rating", "body", "deal_label", "created_at", "updated_at")
       SELECT ${userId('$1')}, NULL, $2, $3::smallint, $6::text, $5, $4::timestamptz, $4::timestamptz
        WHERE ${userId('$1')} IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM "agent_reviews" WHERE "body" = $6::text)`,
      [agentEmail, author, rating, date, deal, text],
    );
  }

  // Conversations across demo accounts and all 3 team agents (2 unread for Daniel)
  const threads: Array<
    [
      string,
      string,
      string | null,
      string,
      Array<[string, string, number, boolean]>,
    ]
  > = [
    [
      'client@bahayhub.test',
      'daniel.bantillo@bahayhub.test',
      'uptown-butuan-2br-condominium',
      'Viewing request',
      [
        [
          'client@bahayhub.test',
          'Hi Daniel! Is the Uptown 2BR unit still available this weekend?',
          1500,
          true,
        ],
        [
          'daniel.bantillo@bahayhub.test',
          'Hello! Yes, it is. Would Saturday morning work for a viewing?',
          1480,
          true,
        ],
        [
          'client@bahayhub.test',
          'Saturday at 10 AM works great for me.',
          45,
          false,
        ],
      ],
    ],
    [
      'carlo.mendoza@bahayhub.test',
      'daniel.bantillo@bahayhub.test',
      'libertad-corner-townhouse',
      'Pag-IBIG inquiry',
      [
        [
          'carlo.mendoza@bahayhub.test',
          'Good day! Can we check the Libertad townhouse tomorrow afternoon?',
          30,
          false,
        ],
      ],
    ],
    [
      'client@bahayhub.test',
      'anthony.adlawon@bahayhub.test',
      'modern-tropical-house-with-pool',
      'Property inquiry',
      [
        [
          'client@bahayhub.test',
          'Hi Anthony! Are pool maintenance details included in the listing?',
          90,
          false,
        ],
      ],
    ],
    [
      'joel.paredes@bahayhub.test',
      'johnmark.lugsanay@bahayhub.test',
      'ampayon-pre-selling-house-and-lot',
      'Site visit',
      [
        [
          'joel.paredes@bahayhub.test',
          'Hi John Mark, confirming our Ampayon site visit this week.',
          75,
          false,
        ],
      ],
    ],
    [
      'client@bahayhub.test',
      'agent@bahayhub.test',
      'uptown-butuan-2br-condominium',
      'Viewing request',
      [
        [
          'client@bahayhub.test',
          'Hi! Is the 2BR unit still available this weekend?',
          1500,
          true,
        ],
        [
          'agent@bahayhub.test',
          'Hello! Yes, it is. Would Saturday work for a viewing?',
          1480,
          true,
        ],
        [
          'client@bahayhub.test',
          'Saturday morning is great. What time?',
          60,
          false,
        ],
      ],
    ],
    [
      'client@bahayhub.test',
      'ace.magbanua@bahayhub.test',
      null,
      'Support',
      [
        [
          'ace.magbanua@bahayhub.test',
          'Welcome to BahayHub! Message us here if you need help.',
          3000,
          true,
        ],
      ],
    ],
    [
      'daniel.bantillo@bahayhub.test',
      'ace.magbanua@bahayhub.test',
      null,
      'Listing verification',
      [
        [
          'daniel.bantillo@bahayhub.test',
          'Could you verify my updated Libertad listing details?',
          400,
          true,
        ],
        [
          'ace.magbanua@bahayhub.test',
          'Checked and confirmed, Daniel.',
          380,
          true,
        ],
      ],
    ],
  ];
  for (const [a, b, slug, topic, messages] of threads) {
    await query(
      `INSERT INTO "conversations" ("user_a_id", "user_b_id", "property_id", "topic", "last_message_at")
       SELECT LEAST(x."id", y."id"), GREATEST(x."id", y."id"), (SELECT "id" FROM "properties" WHERE "slug" = $3::text), $4,
              now() - make_interval(mins => $5::int)
         FROM "users" x, "users" y
        WHERE x."email" = $1 AND y."email" = $2
       ON CONFLICT DO NOTHING`,
      [a, b, slug, topic, Math.min(...messages.map((m) => m[2]))],
    );
    for (const [from, body, minsAgo, read] of messages) {
      await query(
        `INSERT INTO "messages" ("conversation_id", "sender_id", "body", "read_at", "created_at")
         SELECT c."id", ${userId('$4')}, $5::text, CASE WHEN $7::boolean THEN now() END,
                now() - make_interval(mins => $6::int)
           FROM "conversations" c, "users" x, "users" y
          WHERE x."email" = $1 AND y."email" = $2
            AND c."user_a_id" = LEAST(x."id", y."id") AND c."user_b_id" = GREATEST(x."id", y."id")
            AND COALESCE(c."property_id", 0) = COALESCE((SELECT "id" FROM "properties" WHERE "slug" = $3::text), 0)
            AND NOT EXISTS (SELECT 1 FROM "messages" m WHERE m."conversation_id" = c."id" AND m."body" = $5::text)`,
        [a, b, slug, from, body, minsAgo, read],
      );
    }
  }

  await query(
    `INSERT INTO "activity_logs" ("actor_id", "category", "action", "message", "link")
     SELECT NULL, 'system', 'seed.loaded', 'Demo data loaded', NULL
      WHERE NOT EXISTS (SELECT 1 FROM "activity_logs" WHERE "action" = 'seed.loaded')`,
  );
  log(
    'activity: viewings, inquiries, reservations, offers, payment records, reviews, conversations',
  );
}
