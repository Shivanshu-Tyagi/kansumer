const mongoose = require('mongoose');

/**
 * BrandLead
 * Admin's outbound brand-acquisition pipeline — entirely separate from the
 * reactive Brand verification queue (sellers self-onboard and submit their
 * own Brand for review; a BrandLead is admin sourcing a brand before any
 * seller account exists). Admin-only end to end; no seller-side concept of
 * a Lead exists at all.
 *
 * Conversion to a real Brand is deliberately manual (see `link` in
 * brandLeadController) — no auto-invite/auto-provisioning, so the existing
 * seller self-onboarding flow is never touched by this pipeline.
 */

const PIPELINE_STATUSES = [
  'lead',
  'contacted',
  'interested',
  'negotiation',
  'agreement',
  'documents_pending',
  'verification',
  'approved',
  'rejected',
  'live',
];

const brandLeadSchema = new mongoose.Schema(
  {
    brandName: { type: String, required: true, trim: true },
    category: { type: String, trim: true },
    contactName: { type: String, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true },
    potential: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: PIPELINE_STATUSES, default: 'lead' },
    notes: { type: String, trim: true },
    assignedAdmin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    // Set once this Lead produces a real onboarding — pure traceability,
    // never written to automatically.
    linkedBrand: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand' },
  },
  { timestamps: true },
);

brandLeadSchema.index({ status: 1, createdAt: -1 });

brandLeadSchema.statics.PIPELINE_STATUSES = PIPELINE_STATUSES;

module.exports = mongoose.model('BrandLead', brandLeadSchema);
