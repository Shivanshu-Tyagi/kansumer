const BrandLead = require('../models/BrandLead');
const Brand = require('../models/Brand');

const getAll = async (status) => {
  const filter = {};
  if (status) filter.status = status;
  return BrandLead.find(filter).populate('linkedBrand', 'name slug').sort({ createdAt: -1 });
};

const getById = async (id) => {
  return BrandLead.findById(id).populate('linkedBrand', 'name slug');
};

const create = async (data) => {
  if (!data.brandName) {
    const error = new Error('brandName is required');
    error.status = 400;
    throw error;
  }
  return BrandLead.create(data);
};

const FIELDS = [
  'brandName', 'category', 'contactName', 'contactEmail', 'contactPhone',
  'potential', 'priority', 'notes', 'assignedAdmin',
];

const update = async (id, data) => {
  const lead = await BrandLead.findById(id);
  if (!lead) return null;
  FIELDS.forEach((field) => {
    if (data[field] !== undefined) lead[field] = data[field];
  });
  await lead.save();
  return lead;
};

const updateStatus = async (id, status) => {
  if (!BrandLead.PIPELINE_STATUSES.includes(status)) {
    const error = new Error(`status must be one of ${BrandLead.PIPELINE_STATUSES.join(', ')}`);
    error.status = 400;
    throw error;
  }
  const lead = await BrandLead.findById(id);
  if (!lead) return null;
  lead.status = status;
  await lead.save();
  return lead;
};

/** Pure traceability: records that this Lead became a real Brand once a
 * contact has actually signed up as a seller and created one — never
 * writes to Brand, never triggers anything on the seller side. */
const link = async (id, brandId) => {
  const brand = await Brand.findById(brandId);
  if (!brand) {
    const error = new Error('Brand not found');
    error.status = 404;
    throw error;
  }
  const lead = await BrandLead.findById(id);
  if (!lead) return null;
  lead.linkedBrand = brand._id;
  await lead.save();
  return lead.populate('linkedBrand', 'name slug');
};

const remove = async (id) => {
  return BrandLead.findByIdAndDelete(id);
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  updateStatus,
  link,
  remove,
};
