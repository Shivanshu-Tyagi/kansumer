/**
 * One-off repair script. A prior session's backend agent ran an unscoped
 * `db.orders.deleteMany({})` against this dev database while cleaning up
 * its own manual verification step, wiping the entire `Order` collection
 * and leaving 63 SellerOrder documents (plus their dependent ReturnCases,
 * Complaints, SettlementLedgerEntries, and one Payout) pointing at deleted
 * parent orders.
 *
 * This script (1) removes that now-inconsistent orphaned data, then
 * (2) creates a small set of fresh, realistic orders through the REAL
 * order/status services (orderService.createOrder, cartService.addToCart,
 * sellerOrderService.updateStatus) rather than hand-crafting documents —
 * so commission calc, dispatch deadlines, and stock decrement are all
 * genuinely correct, not guessed. A couple of orders are also progressed
 * to 'delivered' and given a real ReturnCase / Complaint so those pages
 * have real content again too.
 *
 *   node backend/scripts/cleanupAndReseedOrders.js
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const SettlementLedgerEntry = require('../models/SettlementLedgerEntry');
const Payout = require('../models/Payout');
const ReturnCase = require('../models/ReturnCase');
const Complaint = require('../models/Complaint');
const Product = require('../models/Product');
const User = require('../models/User');
// Not used directly here, but orderService/sellerOrderService populate
// these refs internally — Mongoose needs every referenced model registered
// on this connection before a populate() call touches it.
require('../models/Brand');
require('../models/Cart');
require('../models/PlatformSettings');

const cartService = require('../services/cartService');
const orderService = require('../services/orderService');
const sellerOrderService = require('../services/sellerOrderService');

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected.\n');

  // --- 1. Clean up the orphaned graph -------------------------------
  const orphanedSellerOrderIds = await SellerOrder.distinct('_id');
  const ledgerDel = await SettlementLedgerEntry.deleteMany({ sellerOrder: { $in: orphanedSellerOrderIds } });
  const payoutDel = await Payout.deleteMany({});
  const returnDel = await ReturnCase.deleteMany({});
  const complaintDel = await Complaint.deleteMany({});
  const sellerOrderDel = await SellerOrder.deleteMany({});
  const orderCountBefore = await Order.countDocuments();
  console.log('Cleanup:');
  console.log(`  SettlementLedgerEntry removed: ${ledgerDel.deletedCount}`);
  console.log(`  Payout removed: ${payoutDel.deletedCount}`);
  console.log(`  ReturnCase removed: ${returnDel.deletedCount}`);
  console.log(`  Complaint removed: ${complaintDel.deletedCount}`);
  console.log(`  SellerOrder removed: ${sellerOrderDel.deletedCount}`);
  console.log(`  Order collection already at: ${orderCountBefore}\n`);

  // --- 2. Reseed real orders through the real services ----------------
  const priya = await User.findOne({ email: 'priya.sharma@example.com' });
  const arjun = await User.findOne({ email: 'arjun.mehta@example.com' });
  let rohan = await User.findOne({ email: 'rohan.verma@example.com' });
  if (!rohan) {
    rohan = await User.create({ name: 'Rohan Verma', email: 'rohan.verma@example.com', password: 'CustomerPass123!', role: 'user', emailVerified: true });
    console.log('customer created: rohan.verma@example.com\n');
  }

  const ADDR = (name, phone) => ({ name, phone, street: '221B Residency Road', city: 'Bengaluru', state: 'Karnataka', zipCode: '560025', country: 'India' });

  const placeOrder = async (customer, skus, paymentMethod = 'cod') => {
    await cartService.clearCart(customer._id).catch(() => {});
    for (const sku of skus) {
      const product = await Product.findOne({ sku });
      if (!product) throw new Error(`Seed product missing: ${sku}. Run seedSampleData.js first.`);
      await cartService.addToCart(customer._id, product._id, 1);
    }
    const order = await orderService.createOrder(customer._id, {
      shippingAddress: ADDR(customer.name, '+91 98765 43210'),
      paymentMethod,
      idempotencyKey: `reseed-${customer._id}-${Date.now()}-${Math.random()}`,
    });
    return order;
  };

  const advance = async (sellerOrderId, sellerUser, path) => {
    for (const status of path) {
      await sellerOrderService.updateStatus(sellerOrderId, status, { user: sellerUser, userType: 'seller' });
    }
  };

  console.log('Seeding orders...');
  const terraSeller = await User.findOne({ email: 'meera@terraloom.example.com' });
  const northwindSeller = await User.findOne({ email: 'karan@northwindoutdoors.example.com' });
  const pureSeller = await User.findOne({ email: 'nisha@pureorigins.example.com' });

  // 1) Priya: delivered order (Terra & Loom) — will get a ReturnCase
  const order1 = await placeOrder(priya, ['TL-CANDLE-01']);
  const so1 = await SellerOrder.findOne({ order: order1._id });
  await advance(so1._id, terraSeller, ['processing', 'shipped', 'delivered']);
  console.log(`  order 1: Priya / Terra & Loom -> delivered (${order1._id})`);

  // 2) Arjun: delivered order (Northwind) — will get a Complaint
  const order2 = await placeOrder(arjun, ['NW-DUMBBELL-01']);
  const so2 = await SellerOrder.findOne({ order: order2._id });
  await advance(so2._id, northwindSeller, ['processing', 'shipped', 'delivered']);
  console.log(`  order 2: Arjun / Northwind Outdoors -> delivered (${order2._id})`);

  // 3) Rohan: shipped, in transit (Pure Origins)
  const order3 = await placeOrder(rohan, ['PO-MULTIVIT-01']);
  const so3 = await SellerOrder.findOne({ order: order3._id });
  await advance(so3._id, pureSeller, ['processing', 'shipped', 'in_transit']);
  console.log(`  order 3: Rohan / Pure Origins -> in transit (${order3._id})`);

  // 4) Priya: still processing (Terra & Loom)
  const order4 = await placeOrder(priya, ['TL-VASE-01']);
  const so4 = await SellerOrder.findOne({ order: order4._id });
  await advance(so4._id, terraSeller, ['processing']);
  console.log(`  order 4: Priya / Terra & Loom -> processing (${order4._id})`);

  // 5) Arjun: fresh pending order (Northwind) — backdate its dispatch
  // deadline so the new NextActions "overdue for dispatch" chip has
  // something real to show, instead of leaving that path unverified.
  const order5 = await placeOrder(arjun, ['NW-YOGAMAT-01']);
  const so5 = await SellerOrder.findOne({ order: order5._id });
  await SellerOrder.findByIdAndUpdate(so5._id, { dispatchDeadline: new Date(Date.now() - 24 * 60 * 60 * 1000) });
  console.log(`  order 5: Arjun / Northwind Outdoors -> pending, dispatch deadline backdated 1 day (${order5._id})`);

  // 6) Rohan: fresh pending order (Dupers Apparel)
  const dupers = await User.findOne({ email: 'asha@duperbrand.example.com' });
  const order6 = await placeOrder(rohan, ['DA-JACKET-01']);
  console.log(`  order 6: Rohan / Dupers Apparel -> pending (${order6._id})`);

  // --- Return + complaint on the two delivered orders -----------------
  await ReturnCase.create({
    order: order1._id,
    sellerOrder: so1._id,
    customer: priya._id,
    seller: terraSeller._id,
    reason: 'Candle arrived with a cracked jar, requesting a replacement or refund.',
    status: 'requested',
  });
  console.log('  return case added on order 1');

  await Complaint.create({
    order: order2._id,
    sellerOrder: so2._id,
    customer: arjun._id,
    seller: northwindSeller._id,
    category: 'delivery_delay',
    description: 'Order took 6 days to arrive despite a 2-day dispatch SLA shown at checkout.',
    status: 'open',
  });
  console.log('  complaint added on order 2\n');

  const finalOrders = await Order.countDocuments();
  const finalSellerOrders = await SellerOrder.countDocuments();
  console.log(`Done. Orders: ${finalOrders}, SellerOrders: ${finalSellerOrders}, Returns: ${await ReturnCase.countDocuments()}, Complaints: ${await Complaint.countDocuments()}`);
  process.exit(0);
};

run().catch((err) => {
  console.error('Failed:', err);
  process.exit(1);
});
