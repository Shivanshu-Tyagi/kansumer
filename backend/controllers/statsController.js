const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const User = require('../models/User');
const Product = require('../models/Product');

const getAdminStats = async (req, res, next) => {
  try {
    const totalUsers = await User.countDocuments({ role: 'user' });
    const totalSellers = await User.countDocuments({ role: 'seller' });
    const totalOrders = await Order.countDocuments();

    // Status/revenue now live per seller sub-order (a checkout can span several
    // sellers, each fulfilling independently — see models/SellerOrder.js).
    const revenueResult = await SellerOrder.aggregate([
      { $match: { status: 'delivered' } },
      {
        $group: {
          _id: null,
          gmv: { $sum: '$subtotal' },
          platformCommissionEarned: { $sum: '$commissionAmount' },
        },
      },
    ]);
    const totalRevenue = revenueResult[0]?.gmv || 0;
    const platformCommissionEarned = revenueResult[0]?.platformCommissionEarned || 0;

    const pendingOrders = await SellerOrder.countDocuments({ status: 'pending' });
    const completedOrders = await SellerOrder.countDocuments({ status: 'delivered' });

    res.json({
      success: true,
      data: {
        totalUsers,
        totalSellers,
        totalRevenue,
        platformCommissionEarned,
        totalOrders,
        pendingOrders,
        completedOrders
      }
    });
  } catch (error) {
    next(error);
  }
};

/** Platform-wide daily revenue/order counts for the last 7 days — same shape
 * and aggregation approach as the seller-scoped GET /api/seller/revenue,
 * just summed across every seller instead of one. */
const getRevenueTrend = async (req, res, next) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const sellerOrders = await SellerOrder.find({
      createdAt: { $gte: sevenDaysAgo },
      status: { $ne: 'cancelled' },
    }).select('createdAt subtotal');

    const dailyData = {};
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyData[dateStr] = { revenue: 0, orders: 0 };
    }

    sellerOrders.forEach((so) => {
      const dateStr = so.createdAt.toISOString().split('T')[0];
      if (dailyData[dateStr]) {
        dailyData[dateStr].revenue += so.subtotal;
        dailyData[dateStr].orders += 1;
      }
    });

    const revenueData = Object.keys(dailyData)
      .map((date) => ({ date, revenue: dailyData[date].revenue, orders: dailyData[date].orders }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json({ success: true, data: revenueData });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdminStats,
  getRevenueTrend,
};
