const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');

const getSalesReport = async (req, res, next) => {
  try {
    const salesData = await Order.aggregate([
      {
        $group: {
          _id: { $month: "$createdAt" },
          revenue: { $sum: "$finalAmount" },
          orders: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedData = salesData.map(item => ({
      month: months[item._id - 1],
      revenue: item.revenue,
      orders: item.orders,
      avgOrder: item.orders > 0 ? Math.round(item.revenue / item.orders) : 0
    }));

    res.json({
      success: true,
      data: formattedData
    });
  } catch (error) {
    next(error);
  }
};

const getProductReport = async (req, res, next) => {
  try {
    const productStats = await Order.aggregate([
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          sold: { $sum: "$items.quantity" },
          revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } }
        }
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "productDetails"
        }
      },
      { $unwind: "$productDetails" },
      {
        $project: {
          product: "$productDetails.title",
          sold: 1,
          revenue: 1
        }
      },
      { $sort: { sold: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: productStats
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSalesReport,
  getProductReport
};
