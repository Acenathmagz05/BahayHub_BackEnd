export enum ReviewStatus {
  PENDING_REVIEW = 'pending_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
}

export enum DocumentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum LicenseType {
  BROKER = 'Real Estate Broker',
  SALESPERSON = 'Salesperson',
}

/**
 * Document kinds collected in the agent application (front-end PRC_DOCS keys
 * plus the license photo). "required" matches the front-end sign-up rules.
 */
export const AGENT_DOCUMENT_KINDS = {
  license: { label: 'PRC license photo', required: true },
  gov_id: { label: 'Government-issued ID', required: true },
  resume: { label: 'Resume / CV', required: true },
  nbi: { label: 'NBI or police clearance', required: true },
  photo: { label: '2x2 photo', required: true },
  ptr: { label: 'Professional Tax Receipt (PTR)', required: true },
  cpd: { label: 'CPD certificate', required: false },
  org: { label: 'Organization membership', required: false },
} as const;

export type AgentDocumentKind = keyof typeof AGENT_DOCUMENT_KINDS;

export const AGENT_DOCUMENT_KIND_VALUES = Object.keys(
  AGENT_DOCUMENT_KINDS,
) as AgentDocumentKind[];

export const ID_TYPES = [
  'PhilSys National ID',
  "Driver's license",
  'Passport',
  'UMID',
  "Voter's ID",
  'Postal ID',
] as const;
