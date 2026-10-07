// Types for the seller's Brand profile (mirrors backend models/Brand.js).
// Separate from onboarding/KYC: a seller's brand is verified independently,
// and both gates must pass before products can be listed.

export type BrandVerificationStatus = 'pending' | 'under_review' | 'verified' | 'rejected';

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
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BrandInput {
  name?: string;
  logo?: string;
  description?: string;
  story?: string;
  category?: string;
  website?: string;
  socialLinks?: SocialLink[];
}
