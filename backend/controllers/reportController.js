const SellerOrder = require('../models/SellerOrder');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');

// One definition of "sales" across the admin: goods value (SellerOrder.subtotal)
// of sub-orders that haven't been cancelled, returned or lost to RTO. Previously
// this summed Order.finalAmount over EVERY order — pending, cancelled and
// refunded included — and grouped by month number alone, so the same month of
// different years merged into one bar.
const NON_REVENUE = ['cancelled', 'returned', 'rto'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const getSalesReport = async (req, res, next) => {
  try {
    const rows = await SellerOrder.aggregate([
      { $match: { status: { $nin: NON_REVENUE } } },
      {
        $group: {
          _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } },
          revenue: { $sum: '$subtotal' },
          orderIds: { $addToSet: '$order' }
        }
      },
      { $sort: { '_id.y': 1, '_id.m': 1 } }
    ]);

    const data = rows.map((r) => {
      const orders = r.orderIds.length;
      return {
        month: `${MONTHS[r._id.m - 1]} ${r._id.y}`,
        revenue: Math.round(r.revenue),
        orders,
        avgOrder: orders > 0 ? Math.round(r.revenue / orders) : 0
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

const getProductReport = async (req, res, next) => {
  try {
    // Line items of the same revenue-counting sub-orders. (This used to group
    // on `items.product`, a field that doesn't exist — the schema calls it
    // `productId` — so every row grouped under null and the report was empty.)
    const productStats = await SellerOrder.aggregate([
      { $match: { status: { $nin: NON_REVENUE } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          sold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.total' }
        }
      },
      { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'productDetails' } },
      { $unwind: '$productDetails' },
      { $project: { product: '$productDetails.title', sold: 1, revenue: 1 } },
      { $sort: { sold: -1 } },
      { $limit: 10 }
    ]);

    res.json({ success: true, data: productStats });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSalesReport,
  getProductReport
};
