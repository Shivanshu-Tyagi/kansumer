import type { BusinessType, PickupType, DocumentType, StepKey } from '../types/onboarding';

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const BUSINESS_TYPES: { value: BusinessType; label: string; hint: string }[] = [
  { value: 'individual', label: 'Individual', hint: 'Selling in your own name, no registered firm' },
  { value: 'proprietorship', label: 'Proprietorship', hint: 'Sole proprietor with a trade name' },
  { value: 'partnership', label: 'Partnership', hint: 'Registered partnership firm' },
  { value: 'llp', label: 'LLP', hint: 'Limited Liability Partnership' },
  { value: 'private_limited', label: 'Private Limited', hint: 'Pvt. Ltd. company with CIN' },
  { value: 'public_limited', label: 'Public Limited', hint: 'Ltd. company with CIN' },
];

export const BUSINESS_TYPE_LABEL: Record<BusinessType, string> = {
  individual: 'Individual',
  proprietorship: 'Proprietorship',
  partnership: 'Partnership',
  llp: 'LLP',
  private_limited: 'Private Limited',
  public_limited: 'Public Limited',
};

export const PICKUP_TYPES: { value: PickupType; label: string }[] = [
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'store', label: 'Retail Store' },
  { value: 'office', label: 'Office' },
  { value: 'fulfillment_center', label: 'Fulfillment Center' },
];

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const DOCUMENT_META: Record<
  DocumentType,
  { label: string; hint: string }
> = {
  gstCertificate: { label: 'GST Certificate', hint: 'GST registration certificate (REG-06)' },
  panDocument: { label: 'PAN Card', hint: 'PAN card of the seller / proprietor' },
  businessPanDocument: { label: 'Business PAN', hint: 'PAN card of the firm / company' },
  cancelledCheque: { label: 'Cancelled Cheque', hint: 'Cancelled cheque of the payout account' },
  signature: { label: 'Signature', hint: 'Signature of the authorized person (image)' },
  addressProof: { label: 'Address Proof', hint: 'Electricity bill / rent agreement (optional)' },
  incorporationCertificate: { label: 'Incorporation Certificate', hint: 'COI / partnership deed (optional)' },
};

/** Steps that are not part of the KYC completion percentage and never block submitting. */
export const OPTIONAL_STEPS: (StepKey | 'review')[] = ['brands'];

/** Ordered wizard steps. `review` is a virtual final step (not part of progress). */
export const STEP_ORDER: (StepKey | 'review')[] = [
  'contact',
  'business',
  'tax',
  'registeredAddress',
  'pickupLocations',
  'brands',
  'bank',
  'documents',
  'grievanceOfficer',
  'agreement',
  'review',
];

export const STEP_TITLES: Record<StepKey | 'review', { title: string; subtitle: string }> = {
  contact: { title: 'Contact Details', subtitle: 'Who should we reach out to about your account?' },
  business: { title: 'Business Details', subtitle: 'Tell us about your business entity' },
  tax: { title: 'GSTIN & PAN', subtitle: 'Tax identifiers required to sell on KANSUMER' },
  registeredAddress: { title: 'Registered Address', subtitle: 'Address as per your GST / business registration' },
  pickupLocations: { title: 'Pickup Locations', subtitle: 'Warehouses or stores we will pick orders up from' },
  brands: { title: 'Brands', subtitle: 'The brand names you sell under (optional, you can add more later)' },
  bank: { title: 'Bank Details', subtitle: 'Account where your payouts will be settled' },
  documents: { title: 'Documents & Signature', subtitle: 'Upload KYC documents for verification' },
  grievanceOfficer: { title: 'Grievance Officer', subtitle: 'Mandatory under the Consumer Protection (E-Commerce) Rules' },
  agreement: { title: 'Agreement & SLA', subtitle: 'Service commitments and the seller agreement' },
  review: { title: 'Review & Submit', subtitle: 'Check everything once before submitting for verification' },
};

export const STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-700 border-gray-200' },
  submitted: { label: 'Submitted', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  under_review: { label: 'Under Review', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Approved', className: 'bg-green-50 text-green-700 border-green-200' },
  rejected: { label: 'Rejected', className: 'bg-red-50 text-red-700 border-red-200' },
};
