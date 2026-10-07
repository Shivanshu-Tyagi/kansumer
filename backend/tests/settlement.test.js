const db = require('./helpers/db');
const settlementService = require('../services/settlementService');
const SettlementLedgerEntry = require('../models/SettlementLedgerEntry');
const { createSeller, createBrand, createProduct, createCustomer } = require('./helpers/factories');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const makeDeliveredSellerOrder = async () => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  const product = await createProduct({ seller, brand, price: 1000 });
  const customer = await createCustomer();

  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 1000, total: 1000 }],
    totalAmount: 1000,
    finalAmount: 1000,
    shippingAddress: { name: 'x', phone: '9999999999', street: 'x', city: 'x', state: 'x', zipCode: '400001' },
  });

  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 1000, total: 1000 }],
    subtotal: 1000,
    commissionPercent: 2,
    commissionAmount: 20,
    payableAmount: 980,
    status: 'delivered',
  });

  return sellerOrder;
};

describe('settlementService.accrueForDelivery', () => {
  it('posts exactly one sale entry and one commission entry for a delivered order', async () => {
    const sellerOrder = await makeDeliveredSellerOrder();
    await settlementService.accrueForDelivery(sellerOrder);

    const entries = await SettlementLedgerEntry.find({ sellerOrder: sellerOrder._id });
    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.type).sort()).toEqual(['commission', 'sale']);
  });

  it('never double-posts when called twice for the same order (e.g. an admin correction re-saving "delivered")', async () => {
    const sellerOrder = await makeDeliveredSellerOrder();
    await settlementService.accrueForDelivery(sellerOrder);
    await settlementService.accrueForDelivery(sellerOrder); // repeat call, same order

    const entries = await SettlementLedgerEntry.find({ sellerOrder: sellerOrder._id });
    expect(entries).toHaveLength(2);
  });

  it('never double-posts under two truly concurrent calls for the same order', async () => {
    const sellerOrder = await makeDeliveredSellerOrder();

    // This is the exact scenario the Phase 1 audit flagged: two settlement
    // triggers landing at the same instant for one sellerOrder must not
    // both win.
    await Promise.all([
      settlementService.accrueForDelivery(sellerOrder),
      settlementService.accrueForDelivery(sellerOrder),
    ]);

    const entries = await SettlementLedgerEntry.find({ sellerOrder: sellerOrder._id });
    expect(entries).toHaveLength(2);
  });
});
