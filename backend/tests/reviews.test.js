const db = require('./helpers/db');
const reviewService = require('../services/reviewService');
const Product = require('../models/Product');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const { createCustomer, createSeller, createBrand, createProduct } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const makeCustomerOrder = async (customer, product, status) => {
  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    totalAmount: product.price,
    finalAmount: product.price,
    shippingAddress: { name: 'x', phone: '9999999999', street: 'x', city: 'x', state: 'x', zipCode: '400001' },
  });
  await SellerOrder.create({
    order: order._id,
    seller: product.seller,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    subtotal: product.price,
    commissionPercent: 2,
    commissionAmount: 0,
    payableAmount: product.price,
    status,
  });
};

describe('reviewService.create — verified purchase gate', () => {
  it('rejects a review from a customer who never bought the product', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customer = await createCustomer();

    await expect(
      reviewService.create(customer._id, product._id, { rating: 5, comment: 'Great!' })
    ).rejects.toThrow(/delivered/i);
  });

  it('rejects a review while the order is still pending (not yet delivered)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customer = await createCustomer();
    await makeCustomerOrder(customer, product, 'pending');

    await expect(
      reviewService.create(customer._id, product._id, { rating: 5, comment: 'Great!' })
    ).rejects.toThrow(/delivered/i);
  });

  it('accepts a review once the order is delivered, and it starts pending (not yet public)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customer = await createCustomer();
    await makeCustomerOrder(customer, product, 'delivered');

    const review = await reviewService.create(customer._id, product._id, { rating: 4, comment: 'Solid product.' });
    expect(review.status).toBe('pending');

    const { reviews: publicReviews } = await reviewService.getForProduct(product._id, null);
    expect(publicReviews).toHaveLength(0); // not visible to the public yet
  });
});

describe('reviewService.updateStatus — moderation and the product rating aggregate', () => {
  it('recomputes Product.rating/reviewCount from approved reviews only', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customerA = await createCustomer();
    const customerB = await createCustomer();
    await makeCustomerOrder(customerA, product, 'delivered');
    await makeCustomerOrder(customerB, product, 'delivered');

    const reviewA = await reviewService.create(customerA._id, product._id, { rating: 5, comment: 'Five stars.' });
    const reviewB = await reviewService.create(customerB._id, product._id, { rating: 3, comment: 'Three stars.' });

    await reviewService.updateStatus(reviewA._id, 'approved');
    let updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.rating).toBe(5);
    expect(updatedProduct.reviewCount).toBe(1);

    // Approving the second brings the average to (5+3)/2 = 4 — rejecting it
    // would NOT count it, which the next assertion checks.
    await reviewService.updateStatus(reviewB._id, 'approved');
    updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.rating).toBe(4);
    expect(updatedProduct.reviewCount).toBe(2);

    await reviewService.updateStatus(reviewB._id, 'rejected');
    updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.rating).toBe(5);
    expect(updatedProduct.reviewCount).toBe(1);
  });

  it('resubmitting an already-approved review demotes it back to pending and drops it from the aggregate', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customer = await createCustomer();
    await makeCustomerOrder(customer, product, 'delivered');

    const review = await reviewService.create(customer._id, product._id, { rating: 5, comment: 'Great!' });
    await reviewService.updateStatus(review._id, 'approved');

    await reviewService.create(customer._id, product._id, { rating: 2, comment: 'Actually, changed my mind.' });

    const updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.reviewCount).toBe(0);
    expect(updatedProduct.rating).toBe(0);
  });
});
