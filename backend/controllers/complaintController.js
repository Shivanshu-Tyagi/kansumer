const complaintService = require('../services/complaintService');

const create = async (req, res, next) => {
  try {
    const complaint = await complaintService.create(req.user._id, req.body);
    res.status(201).json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

const getMine = async (req, res, next) => {
  try {
    const complaints = await complaintService.getMineAsCustomer(req.user._id);
    res.json({ success: true, data: complaints });
  } catch (error) {
    next(error);
  }
};

const getOne = async (req, res, next) => {
  try {
    const complaint = await complaintService.loadForActor(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

const getMineAsSeller = async (req, res, next) => {
  try {
    const complaints = await complaintService.getMineAsSeller(req.user._id, req.query);
    res.json({ success: true, data: complaints });
  } catch (error) {
    next(error);
  }
};

const getAllForAdmin = async (req, res, next) => {
  try {
    const result = await complaintService.getAllForAdmin(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

const addMessage = async (req, res, next) => {
  try {
    const complaint = await complaintService.addMessage(req.params.id, { user: req.user, userType: req.userType }, req.body.message);
    res.json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

const resolve = async (req, res, next) => {
  try {
    const complaint = await complaintService.resolve(req.params.id, { user: req.user, userType: req.userType }, req.body.resolution);
    res.json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

const escalate = async (req, res, next) => {
  try {
    const complaint = await complaintService.escalate(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

const reopen = async (req, res, next) => {
  try {
    const complaint = await complaintService.reopen(req.params.id, { user: req.user, userType: req.userType }, req.body.reason);
    res.json({ success: true, data: complaint });
  } catch (error) {
    next(error);
  }
};

module.exports = { reopen, create, getMine, getOne, getMineAsSeller, getAllForAdmin, addMessage, resolve, escalate };
