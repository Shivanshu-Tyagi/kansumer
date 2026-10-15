const { sendCsv } = require('../utils/csv');
const orderService = require('../services/orderService');
const sellerOrderService = require('../services/sellerOrderService');
const Cart = require('../models/Cart');

const createOrder = async (req, res, next) => {
  try {
    const order = await orderService.createOrder(req.user._id, req.body);
    res.status(201).json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

const getUserOrders = async (req, res, next) => {
  try {
    const result = await orderService.getUserOrders(req.user._id, req.query);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const getOrderById = async (req, res, next) => {
  try {
    const order = await orderService.getOrderForViewer(req.params.id, req.user, req.userType);
    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

const exportAllOrders = async (req, res, next) => {
  try {
    const { headers, rows } = await orderService.exportAllOrders(req.query);
    sendCsv(res, 'orders', headers, rows);
  } catch (error) {
    next(error);
  }
};

const getAllOrders = async (req, res, next) => {
  try {
    const result = await orderService.getAllOrders(req.query);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

// GET /orders/:id/track — aggregated across every seller sub-order the caller can view
const trackOrder = async (req, res, next) => {
  try {
    const tracking = await orderService.trackOrderShipments(req.params.id, req.user, req.userType);
    res.json({
      success: true,
      data: tracking
    });
  } catch (error) {
    next(error);
  }
};

// GET /orders/track/:shipmentId — resolved back to its seller sub-order so that
// the Shiprocket proxy cannot be used to look up arbitrary shipments
const trackShipment = async (req, res, next) => {
  try {
    const tracking = await sellerOrderService.trackByShipmentId(req.params.shipmentId, {
      user: req.user,
      userType: req.userType,
    });
    res.json({
      success: true,
      data: tracking
    });
  } catch (error) {
    next(error);
  }
};

const applyCoupon = async (req, res, next) => {
  try {
    const { code } = req.body;
    const cart = await Cart.findOne({ userId: req.user._id }).populate('items.productId', 'seller');

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart is empty'
      });
    }

    const result = await orderService.validateCoupon(code, req.user._id, cart);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const cancelOrder = async (req, res, next) => {
  try {
    const order = await orderService.cancelOrder(req.params.id, req.user._id);
    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

const adminCancelOrder = async (req, res, next) => {
  try {
    const order = await orderService.adminCancelOrder(req.params.id, { user: req.user, userType: req.userType });
    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

const requestReturn = async (req, res, next) => {
  try {
    const reason = typeof req.body.reason === 'string' ? req.body.reason.slice(0, 1000) : '';
    const order = await orderService.requestReturn(req.params.id, req.user._id, reason);
    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createOrder,
  getUserOrders,
  getOrderById,
  getAllOrders,
  exportAllOrders,
  trackOrder,
  trackShipment,
  applyCoupon,
  cancelOrder,
  adminCancelOrder,
  requestReturn
};
