// Types for the seller's Brand profile (mirrors backend models/Brand.js).
// Separate from onboarding/KYC: a seller's brand is verified independently,
// and both gates must pass before products can be listed.

export type BrandVerificationStatus = 'draft' | 'pending' | 'under_review' | 'verified' | 'rejected';
export type BrandType = 'owner' | 'private_label' | 'authorised_reseller';
export type TrademarkStatus = 'registered' | 'applied' | 'none';

export interface SocialLink {
  platform: string;
  url: string;
}

export interface Brand {
  _id: string;
  seller: string;
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  story?: string;
  category?: string;
  website?: string;
  socialLinks: SocialLink[];
  verificationStatus: BrandVerificationStatus;
  rejectionReason?: string;
  approvedAt?: string;
  submittedAt?: string;
  isActive: boolean;
  country?: string;
  brandType?: BrandType;
  legalOwnerName?: string;
  trademark?: { status?: TrademarkStatus; number?: string; classNumber?: number; filedOn?: string; validUntil?: string; certificate?: string };
  authorisation?: { letter?: string; validUntil?: string; purchaseInvoice?: string };
  /** `url` is a short-lived signed link, `file` the stored path (needed to remove it) */
  proofPhotos?: { url: string; file: string }[];
  contact?: { email?: string; phone?: string };
  declaration?: { acceptedAt?: string };
  /** What is still needed before a draft or rejected brand can be submitted */
  missing?: { field: string; message: string }[];
  /** Why products cannot be listed under it right now, or null */
  blockReason?: string | null;
  /** How many of this seller's products are listed under the brand (from the brands list) */
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface BrandInput {
  name?: string;
  country?: string;
  brandType?: BrandType;
  legalOwnerName?: string;
  trademark?: { status?: TrademarkStatus; number?: string; classNumber?: number | string; filedOn?: string; validUntil?: string };
  authorisation?: { validUntil?: string };
  contact?: { email?: string; phone?: string };
  declaration?: boolean;
  logo?: string;
  description?: string;
  story?: string;
  category?: string;
  website?: string;
  socialLinks?: SocialLink[];
}
