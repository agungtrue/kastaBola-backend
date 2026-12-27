export enum PlanType {
  PAY_PER_EVENT = 'PAY_PER_EVENT', // Pass 24 Jam (Match Pass)
  MONTHLY_SUBS = 'MONTHLY_SUBS',   // Subskripsi Bulanan EO
  YEARLY_SUBS = 'YEARLY_SUBS',     // Subskripsi Tahunan EO
}

export enum SubsStatus {
  TRIAL = 'TRIAL',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum InvoiceStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  EXPIRED = 'EXPIRED',
  FAILED = 'FAILED',
}