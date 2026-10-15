const multer = require("multer");
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const { DOCUMENT_TYPES } = require("../utils/sellerProfileValidation");

/**
 * Upload middleware for seller KYC documents (GST certificate, PAN, cancelled
 * cheque, signature ...). Accepts images and PDFs up to 5MB. Images are
 * normalised to JPEG (max 1600px) to keep the upload folder small; PDFs are
 * stored as-is. Files land in /uploads/seller-docs; they are NOT served by the
 * public static route — see utils/documentUrls.js and GET /api/seller/documents.
 */

const DOCS_DIR = path.join(__dirname, "../uploads/seller-docs");

const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
];

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error("Only JPG, PNG, WEBP images or PDF files are allowed");
    err.statusCode = 400;
    cb(err, false);
  }
};

const uploadDocument = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const ensureDir = () => {
  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }
};

const safe = (s) => String(s || "doc").replace(/[^a-zA-Z0-9_-]/g, "");

/** Persists req.file to disk and sets req.storedDocument = { filename, url } */
const storeDocument = async (req, res, next) => {
  if (!req.file) return next();

  // Never write anything to disk for an unauthenticated request or an
  // unknown document type.
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Not authorized" });
  }
  const allowed = req.allowedDocumentTypes || DOCUMENT_TYPES;
  if (!allowed.includes(req.body.type)) {
    return res.status(400).json({
      success: false,
      message: `Invalid document type. Allowed: ${allowed.join(", ")}`,
    });
  }

  try {
    ensureDir();
    const ownerId = String(req.user._id);
    const type = safe(req.body.type);
    const stamp = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;

    let filename;
    if (req.file.mimetype === "application/pdf") {
      // The client-declared MIME type is not proof — check the file's own header
      if (!req.file.buffer.subarray(0, 1024).toString("latin1").includes("%PDF-")) {
        return res.status(400).json({ success: false, message: "That file is not a valid PDF" });
      }
      filename = `${ownerId}-${type}-${stamp}.pdf`;
      await fs.promises.writeFile(path.join(DOCS_DIR, filename), req.file.buffer);
    } else {
      filename = `${ownerId}-${type}-${stamp}.jpeg`;
      await sharp(req.file.buffer)
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .toFormat("jpeg")
        .jpeg({ quality: 85 })
        .toFile(path.join(DOCS_DIR, filename));
    }

    req.storedDocument = {
      filename,
      url: `/uploads/seller-docs/${filename}`,
      mimetype: req.file.mimetype === "application/pdf" ? "application/pdf" : "image/jpeg",
    };
    next();
  } catch (err) {
    next(err);
  }
};

/** Best-effort removal of a previously stored document (ignores missing files). */
const removeStoredDocument = async (url) => {
  if (!url || !url.startsWith("/uploads/seller-docs/")) return;
  const filename = path.basename(url);
  try {
    await fs.promises.unlink(path.join(DOCS_DIR, filename));
  } catch (_) {
    /* already gone */
  }
};

module.exports = { uploadDocument, storeDocument, removeStoredDocument };
