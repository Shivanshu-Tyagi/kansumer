const mongoose = require('mongoose');

/**
 * One document per integration ("mail", later "sms", "payments", ...).
 * Secrets inside `config` are stored encrypted (see utils/secretBox.js) and
 * are never returned to clients in plain text.
 */
const integrationSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true }, // e.g. "mail"
    provider: { type: String, trim: true }, // e.g. "zeptomail"
    enabled: { type: Boolean, default: false },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    // Per-event on/off switches, e.g. { order_confirmation: true }
    notifications: { type: Map, of: Boolean, default: {} },
    lastTest: {
      at: { type: Date },
      ok: { type: Boolean },
      message: { type: String },
      to: { type: String },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true, minimize: false },
);

module.exports = mongoose.model('IntegrationSetting', integrationSettingSchema);
