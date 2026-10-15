// Types for the seller onboarding / KYC profile (mirrors backend SellerProfile)

export type BusinessType =
  | 'individual'
  | 'proprietorship'
  | 'partnership'
  | 'llp'
  | 'private_limited'
  | 'public_limited';

export type PickupType = 'warehouse' | 'store' | 'office' | 'fulfillment_center';
export type AccountType = 'savings' | 'current';
export type OnboardingStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';

export type DocumentType =
  | 'gstCertificate'
  | 'panDocument'
  | 'businessPanDocument'
  | 'cancelledCheque'
  | 'signature'
  | 'addressProof'
  | 'incorporationCertificate';

export interface Person {
  name?: string;
  designation?: string;
  mobile?: string;
  email?: string;
  pan?: string;
  din?: string;
}

export interface Address {
  line1?: string;
  line2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

export interface Contact {
  name?: string;
  mobile?: string;
  alternateMobile?: string;
  email?: string;
}

export interface Business {
  type?: BusinessType | '';
  legalName?: string;
  displayName?: string;
  description?: string;
  cin?: string;
  incorporationDate?: string;
  authorizedSignatory?: Person;
  members?: Person[];
}

export interface Tax {
  gstin?: string;
  gstRegisteredName?: string;
  gstRegisteredAddress?: string;
  gstExempt?: boolean;
  gstExemptReason?: string;
  pan?: string;
  panName?: string;
  businessPan?: string;
}

export interface PickupLocation {
  locationId: string;
  name: string;
  contactPerson?: string;
  mobile?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  gstin?: string;
  type?: PickupType;
  isDefault?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type PickupLocationInput = Omit<PickupLocation, 'locationId' | 'createdAt' | 'updatedAt'>;

export interface Bank {
  accountHolderName?: string;
  bankName?: string;
  branch?: string;
  accountNumber?: string;
  ifsc?: string;
  accountType?: AccountType | '';
}

export type Documents = Partial<Record<DocumentType, string>>;

export interface GrievanceOfficer {
  name?: string;
  designation?: string;
  email?: string;
  mobile?: string;
  address?: string;
}

export interface Sla {
  dispatchTimeDays?: number;
  returnWindowDays?: number;
  workingDays?: string[];
  freeDelivery?: { enabled?: boolean; minOrderAmount?: number };
  returnPolicy?: string;
  supportEmail?: string;
  supportPhone?: string;
}

export interface Agreement {
  acceptedTerms?: boolean;
  acceptedSellerAgreement?: boolean;
  acceptedAt?: string;
  acceptedVersion?: string;
  sla?: Sla;
}

export interface OnboardingMeta {
  completionPercent: number;
  completedSteps: string[];
  isComplete: boolean;
  status: OnboardingStatus;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

export interface SellerProfile {
  _id?: string;
  user: string;
  contact?: Contact;
  business?: Business;
  tax?: Tax;
  registeredAddress?: Address;
  pickupLocations: PickupLocation[];
  bank?: Bank;
  documents?: Documents;
  grievanceOfficer?: GrievanceOfficer;
  agreement?: Agreement;
  onboarding: OnboardingMeta;
  createdAt?: string;
  updatedAt?: string;
}

export type StepKey =
  | 'contact'
  | 'business'
  | 'tax'
  | 'registeredAddress'
  | 'pickupLocations'
  | 'brands'
  | 'bank'
  | 'documents'
  | 'grievanceOfficer'
  | 'agreement';

export interface ProgressStep {
  key: StepKey;
  label: string;
  weight: number;
  complete: boolean;
  missing: string[];
}

export interface OnboardingProgress {
  percent: number;
  isComplete: boolean;
  completedSteps: string[];
  totalSteps: number;
  completedCount: number;
  steps: ProgressStep[];
}

/** Sections accepted by PUT /seller/profile */
export interface ProfileSectionsUpdate {
  contact?: Contact;
  business?: Business;
  tax?: Tax;
  registeredAddress?: Address;
  bank?: Bank;
  grievanceOfficer?: GrievanceOfficer;
  agreement?: Agreement;
}
