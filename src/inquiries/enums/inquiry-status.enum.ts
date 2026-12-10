export enum InquiryStatus {
  NEW = 'new',
  READ = 'read',
  REPLIED = 'replied',
  CLOSED = 'closed',
}

export enum InquiryPriority {
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

/**
 * Request routing used by the admin "Client requests" and the agent
 * "Assigned requests" tabs (front-end labels: New, Assigned, Contacted,
 * Tour Scheduled, In Progress, Resolved).
 */
export enum InquiryRoutingStatus {
  NEW = 'new',
  ASSIGNED = 'assigned',
  CONTACTED = 'contacted',
  TOUR_SCHEDULED = 'tour_scheduled',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
}
