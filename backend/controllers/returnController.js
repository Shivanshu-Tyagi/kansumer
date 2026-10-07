const returnService = require('../services/returnService');

const getMine = async (req, res, next) => {
  try {
    const returns = await returnService.getMineAsCustomer(req.user._id);
    res.json({ success: true, data: returns });
  } catch (error) {
    next(error);
  }
};

const getOne = async (req, res, next) => {
  try {
    const returnCase = await returnService.loadForActor(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const getMineAsSeller = async (req, res, next) => {
  try {
    const returns = await returnService.getMineAsSeller(req.user._id, req.query);
    res.json({ success: true, data: returns });
  } catch (error) {
    next(error);
  }
};

const getAllForAdmin = async (req, res, next) => {
  try {
    const result = await returnService.getAllForAdmin(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

const reviewReturn = async (req, res, next) => {
  try {
    const returnCase = await returnService.reviewReturn(req.params.id, req.body.decision, req.body.reason, {
      user: req.user,
      userType: req.userType,
    });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const markReceived = async (req, res, next) => {
  try {
    const returnCase = await returnService.markReceived(req.params.id, req.body.inspectionResult, req.body.note, {
      user: req.user,
      userType: req.userType,
    });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const processRefund = async (req, res, next) => {
  try {
    const returnCase = await returnService.processRefund(
      req.params.id,
      { user: req.user, userType: req.userType },
      { override: req.body.override === true },
    );
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const scheduleReturnPickup = async (req, res, next) => {
  try {
    const returnCase = await returnService.scheduleReturnPickup(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const advancePickupStatus = async (req, res, next) => {
  try {
    const returnCase = await returnService.advancePickupStatus(req.params.id, req.body.status, {
      user: req.user,
      userType: req.userType,
    });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

const escalateReturn = async (req, res, next) => {
  try {
    const returnCase = await returnService.escalateReturn(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: returnCase });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMine,
  getOne,
  getMineAsSeller,
  getAllForAdmin,
  reviewReturn,
  markReceived,
  processRefund,
  scheduleReturnPickup,
  advancePickupStatus,
  escalateReturn,
};
