const sellerOrderService = require('../services/sellerOrderService');
const { sendCsv } = require('../utils/csv');

const getMine = async (req, res, next) => {
  try {
    const result = await sellerOrderService.getMine(req.user._id, req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

const exportMine = async (req, res, next) => {
  try {
    const { headers, rows } = await sellerOrderService.exportMine(req.user._id, req.query);
    sendCsv(res, 'orders', headers, rows);
  } catch (error) {
    next(error);
  }
};

const getOne = async (req, res, next) => {
  try {
    const sellerOrder = await sellerOrderService.getOne(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: sellerOrder });
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const sellerOrder = await sellerOrderService.updateStatus(req.params.id, req.body.status, {
      user: req.user,
      userType: req.userType,
    });
    res.json({ success: true, data: sellerOrder });
  } catch (error) {
    next(error);
  }
};

const createShipment = async (req, res, next) => {
  try {
    const shipment = await sellerOrderService.createShipment(
      req.params.id,
      { user: req.user, userType: req.userType },
      { pickupLocationId: req.body?.pickupLocationId },
    );
    res.json({ success: true, data: shipment });
  } catch (error) {
    next(error);
  }
};

const retryAwb = async (req, res, next) => {
  try {
    const sellerOrder = await sellerOrderService.retryAwb(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: sellerOrder });
  } catch (error) {
    next(error);
  }
};

const trackShipment = async (req, res, next) => {
  try {
    const tracking = await sellerOrderService.trackShipment(req.params.id, { user: req.user, userType: req.userType });
    res.json({ success: true, data: tracking });
  } catch (error) {
    next(error);
  }
};

module.exports = { getMine, exportMine, getOne, updateStatus, createShipment, retryAwb, trackShipment };
