// What a brand must have before it can be sent to admin, and which edits reopen a verified brand.
// One place, used by the seller endpoints, the submit check and the admin review.

const HTTP_URL = /^https?:\/\/[^\s]+\.[^\s]+$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+]?[0-9 ()-]{7,16}$/;

const TYPE_LABEL = { owner: 'I own this brand', private_label: 'My own private label', authorised_reseller: 'I am an authorised seller of this brand' };

const hasText = (v) => typeof v === 'string' && v.trim().length > 0;
const asDate = (v) => (v ? new Date(v) : null);

/**
 * Everything still missing for a submission, as [{ field, message }]. Empty means ready to send.
 * `brand` is a Brand document (or plain object) loaded WITH its private fields.
 */
const missingForSubmission = (brand) => {
  const b = brand.toObject ? brand.toObject() : brand;
  const tm = b.trademark || {};
  const auth = b.authorisation || {};
  const missing = [];
  const need = (field, ok, message) => { if (!ok) missing.push({ field, message }); };

  need('name', hasText(b.name), 'Brand name');
  need('description', hasText(b.description), 'A short description');
  need('logo', hasText(b.logo), 'A logo');
  need('brandType', !!b.brandType, 'How you relate to the brand (owner, private label or authorised seller)');
  need('proofPhotos', (b.proofPhotos || []).length > 0, 'At least one photo of a product or its packaging showing the brand name');

  if (b.brandType === 'owner' || b.brandType === 'private_label') {
    need('legalOwnerName', hasText(b.legalOwnerName), 'The legal name of the company that owns the brand');
  }
  if (b.brandType === 'owner') {
    need('trademark.status', tm.status === 'registered' || tm.status === 'applied', 'Your trademark status (registered, or application filed). An owned brand needs one of the two');
  }
  if (tm.status === 'registered' || tm.status === 'applied') {
    need('trademark.number', hasText(tm.number), tm.status === 'registered' ? 'The trademark registration number' : 'The trademark application number');
    need('trademark.classNumber', !!tm.classNumber, 'The trademark class (1 to 45)');
    need('trademark.certificate', hasText(tm.certificate), tm.status === 'registered' ? 'The trademark registration certificate' : 'The trademark application acknowledgement');
    if (tm.status === 'registered') {
      need('trademark.validUntil', !!tm.validUntil && asDate(tm.validUntil) > new Date(), 'A trademark validity date that has not passed');
    }
  }
  if (b.brandType === 'authorised_reseller') {
    need('legalOwnerName', hasText(b.legalOwnerName), 'The name of the company that owns the brand');
    need('authorisation.letter', hasText(auth.letter), 'The authorisation letter from the brand owner');
    need('authorisation.validUntil', !!auth.validUntil && asDate(auth.validUntil) > new Date(), 'The date the authorisation is valid until (it must not have passed)');
    need('authorisation.purchaseInvoice', hasText(auth.purchaseInvoice), 'A purchase invoice from the brand or its distributor');
  }
  need('declaration', !!(b.declaration && b.declaration.acceptedAt), 'Confirm the declaration that the brand details are true and the products are genuine');
  return missing;
};

/** Fields the identity of a brand rests on. Changing one on a verified brand sends it back to review. */
const REVIEW_SENSITIVE = ['name', 'brandType', 'legalOwnerName', 'trademark', 'authorisation'];

/** Why products cannot be listed under this brand right now, or null when they can. */
const blockReason = (brand) => {
  const b = brand.toObject ? brand.toObject() : brand;
  const label = b.name ? `"${b.name}"` : 'This brand';
  if (b.verificationStatus !== 'verified' || b.isActive === false) return `${label} must be verified by admin before products can be listed under it`;
  const until = b.authorisation && b.authorisation.validUntil;
  if (b.brandType === 'authorised_reseller' && until && new Date(until) < new Date()) {
    return `Your authorisation for ${label} has expired. Upload a new letter and send it for review`;
  }
  return null;
};

module.exports = { missingForSubmission, REVIEW_SENSITIVE, blockReason, TYPE_LABEL, HTTP_URL, EMAIL, PHONE };
