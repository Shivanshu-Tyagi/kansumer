const mongoose = require('mongoose');

const taxRuleSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ['VAT', 'GST', 'Sales Tax'], required: true },
  rate: { type: Number, required: true },
  region: { type: String, required: true },
  applicableOn: { type: String, required: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' }
}, {
  timestamps: true
});

module.exports = mongoose.model('TaxRule', taxRuleSchema);
