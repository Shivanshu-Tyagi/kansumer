const db = require('./helpers/db');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const { createSeller, createBrand, createProduct, createCustomer, testShippingAddress } = require('./helpers/factories');

// shippingService makes real HTTP calls to Shiprocket — mocked here so
// retryAwb's own logic (eligibility guards, what it does with a
// success/failure result) is tested directly, the same way this project's
// Shiprocket integration has always been verified against a mock rather
// than the real API in an automated run.
jest.mock('../services/shippingService');
const shippingService = require('../services/shippingService');
const sellerOrderService = require('../services/sellerOrderService');

beforeAll(() => db.connect());
afterEach(() => {
  jest.clearAllMocks();
  return db.clearDatabase();
});
afterAll(() => db.disconnect());

const makeSellerOrder = async ({ shipmentId, awb } = {}) => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  const product = await createProduct({ seller, brand, price: 500 });
  const customer = await createCustomer();

  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
    totalAmount: 500,
    finalAmount: 500,
    shippingAddress: testShippingAddress(),
  });

  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
    subtotal: 500,
    commissionPercent: 2,
    commissionAmount: 10,
    payableAmount: 490,
    status: 'processing',
    shipmentId,
    awb,
  });

  return { seller, order, sellerOrder };
};

const asSeller = (seller) => ({ user: seller, userType: 'seller' });

describe('sellerOrderService.retryAwb', () => {
  it('throws when no shipment exists yet', async () => {
    const { seller, sellerOrder } = await makeSellerOrder({ shipmentId: undefined });
    await expect(sellerOrderService.retryAwb(sellerOrder._id, asSeller(seller))).rejects.toThrow(
      'No shipment exists yet for this seller order',
    );
    expect(shippingService.assignAWB).not.toHaveBeenCalled();
  });

  it('throws when a courier is already assigned', async () => {
    const { seller, sellerOrder } = await makeSellerOrder({ shipmentId: 'SR123', awb: 'AWB999' });
    await expect(sellerOrderService.retryAwb(sellerOrder._id, asSeller(seller))).rejects.toThrow(
      'A courier is already assigned to this shipment',
    );
    expect(shippingService.assignAWB).not.toHaveBeenCalled();
  });

  it('assigns the courier and saves it when Shiprocket now has one serviceable', async () => {
    const { seller, sellerOrder } = await makeSellerOrder({ shipmentId: 'SR123', awb: undefined });
    shippingService.assignAWB.mockResolvedValue({
      awb: 'AWB456',
      courierName: 'Delhivery',
      trackingUrl: 'https://shiprocket.co/tracking/AWB456',
    });

    const updated = await sellerOrderService.retryAwb(sellerOrder._id, asSeller(seller));
    expect(updated.awb).toBe('AWB456');
    expect(updated.courierName).toBe('Delhivery');

    const persisted = await SellerOrder.findById(sellerOrder._id);
    expect(persisted.awb).toBe('AWB456');
  });

  it('surfaces the real Shiprocket failure reason instead of a generic message', async () => {
    const { seller, sellerOrder } = await makeSellerOrder({ shipmentId: 'SR123', awb: undefined });
    shippingService.assignAWB.mockResolvedValue({
      awb: null,
      courierName: null,
      trackingUrl: null,
      error: 'No courier serviceable for pincode 400001',
    });

    await expect(sellerOrderService.retryAwb(sellerOrder._id, asSeller(seller))).rejects.toThrow(
      'No courier serviceable for pincode 400001',
    );

    const persisted = await SellerOrder.findById(sellerOrder._id);
    expect(persisted.awb).toBeUndefined();
  });
});
