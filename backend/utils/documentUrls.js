const path = require('path');
const jwt = require('jsonwebtoken');

/**
 * Seller KYC documents (PAN, cancelled cheque, signature, ...) are stored on
 * disk under /uploads/seller-docs but are NOT served by the public static
 * route. Instead the API hands out short-lived signed URLs that resolve to
 * GET /api/seller/documents/:filename, which re-checks the signature.
 */

const STORED_PREFIX = '/uploads/seller-docs/';
const DOC_TOKEN_TTL = process.env.DOCUMENT_URL_TTL || '30m';

// <24-hex owner id>-<documentType>-<timestamp>-<random>.<pdf|jpeg>
const FILENAME_RE = /^[a-f0-9]{24}-[A-Za-z0-9_]{1,40}-\d{1,20}-\d{1,10}\.(pdf|jpeg)$/;

const isValidDocumentFilename = (filename) =>
  typeof filename === 'string' && FILENAME_RE.test(filename) && path.basename(filename) === filename;

const ownerIdFromFilename = (filename) => (isValidDocumentFilename(filename) ? filename.slice(0, 24) : null);

const signDocumentUrl = (storedUrl) => {
  if (!storedUrl || typeof storedUrl !== 'string') return storedUrl;
  if (!storedUrl.startsWith(STORED_PREFIX)) return storedUrl; // external / legacy values
  const filename = path.basename(storedUrl);
  if (!isValidDocumentFilename(filename)) return undefined;
  const token = jwt.sign({ doc: filename, kind: 'document' }, process.env.JWT_SECRET, {
    expiresIn: DOC_TOKEN_TTL,
  });
  return `/api/seller/documents/${encodeURIComponent(filename)}?t=${token}`;
};

const verifyDocumentToken = (token, filename) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded.kind === 'document' && decoded.doc === filename;
  } catch (_) {
    return false;
  }
};

/** Returns a copy of a profile's `documents` map with signed URLs. */
const serializeDocuments = (documents) => {
  if (!documents) return documents;
  const plain = typeof documents.toObject === 'function' ? documents.toObject() : documents;
  const out = {};
  Object.keys(plain).forEach((key) => {
    if (plain[key]) out[key] = signDocumentUrl(plain[key]);
  });
  return out;
};

/** Plain-object copy of a SellerProfile with document URLs signed. */
const serializeProfile = (profile) => {
  if (!profile) return profile;
  const obj = typeof profile.toObject === 'function' ? profile.toObject() : { ...profile };
  obj.documents = serializeDocuments(obj.documents);
  return obj;
};

module.exports = {
  STORED_PREFIX,
  isValidDocumentFilename,
  ownerIdFromFilename,
  signDocumentUrl,
  verifyDocumentToken,
  serializeDocuments,
  serializeProfile,
};
