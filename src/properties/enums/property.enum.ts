export enum ListingType {
  SALE = 'sale',
  RENT = 'rent',
}

export enum PropertyStatus {
  AVAILABLE = 'available',
  RESERVED = 'reserved',
  SOLD = 'sold',
  RENTED = 'rented',
}

export enum PropertySort {
  NEWEST = 'newest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  AREA_DESC = 'area_desc',
}

/** Front-end labels: Ready For Occupancy (RFO), Pre-selling, Secondary / Resale Market */
export enum TurnoverStage {
  PRE_SELLING = 'pre_selling',
  READY_FOR_OCCUPANCY = 'ready_for_occupancy',
  RESALE = 'resale',
}

/** Listing review step. Only "published" listings appear in public search. */
export enum ModerationStatus {
  DRAFT = 'draft',
  AWAITING_REVIEW = 'awaiting_review',
  PUBLISHED = 'published',
  NEEDS_REVISION = 'needs_revision',
  REJECTED = 'rejected',
}
