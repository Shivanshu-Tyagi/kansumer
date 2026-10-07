const brandLeadService = require('../services/brandLeadService');

const getBrandLeads = async (req, res, next) => {
  try {
    const leads = await brandLeadService.getAll(req.query.status);
    res.json({ success: true, data: leads });
  } catch (error) {
    next(error);
  }
};

const getBrandLead = async (req, res, next) => {
  try {
    const lead = await brandLeadService.getById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Brand lead not found' });
    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

const createBrandLead = async (req, res, next) => {
  try {
    const lead = await brandLeadService.create(req.body);
    res.status(201).json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

const updateBrandLead = async (req, res, next) => {
  try {
    const lead = await brandLeadService.update(req.params.id, req.body);
    if (!lead) return res.status(404).json({ success: false, message: 'Brand lead not found' });
    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

const updateBrandLeadStatus = async (req, res, next) => {
  try {
    const lead = await brandLeadService.updateStatus(req.params.id, req.body.status);
    if (!lead) return res.status(404).json({ success: false, message: 'Brand lead not found' });
    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

const linkBrandLead = async (req, res, next) => {
  try {
    const { brandId } = req.body;
    if (!brandId) return res.status(400).json({ success: false, message: 'brandId is required' });
    const lead = await brandLeadService.link(req.params.id, brandId);
    if (!lead) return res.status(404).json({ success: false, message: 'Brand lead not found' });
    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

const deleteBrandLead = async (req, res, next) => {
  try {
    const lead = await brandLeadService.remove(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Brand lead not found' });
    res.json({ success: true, message: 'Brand lead deleted' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getBrandLeads,
  getBrandLead,
  createBrandLead,
  updateBrandLead,
  updateBrandLeadStatus,
  linkBrandLead,
  deleteBrandLead,
};
