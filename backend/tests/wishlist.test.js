const db = require('./helpers/db');
const wishlistService = require('../services/wishlistService');
const { createCustomer, createSeller, createBrand, createProduct } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('wishlistService', () => {
  it('starts empty for a new customer', async () => {
    const customer = await createCustomer();
    const wishlist = await wishlistService.getWishlist(customer._id);
    expect(wishlist.items).toHaveLength(0);
  });

  it('adds a product and does not duplicate it on a second add', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });

    await wishlistService.addItem(customer._id, product._id);
    const wishlist = await wishlistService.addItem(customer._id, product._id);

    expect(wishlist.items).toHaveLength(1);
    expect(String(wishlist.items[0].productId._id)).toBe(String(product._id));
  });

  it('removes a saved product', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });

    await wishlistService.addItem(customer._id, product._id);
    const wishlist = await wishlistService.removeItem(customer._id, product._id);

    expect(wishlist.items).toHaveLength(0);
  });

  it('rejects adding a product that does not exist', async () => {
    const customer = await createCustomer();
    const fakeId = '000000000000000000000000';
    await expect(wishlistService.addItem(customer._id, fakeId)).rejects.toThrow(/not found/i);
  });

  it('keeps each customer\'s wishlist separate from every other customer\'s', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const customerA = await createCustomer();
    const customerB = await createCustomer();

    await wishlistService.addItem(customerA._id, product._id);

    const wishlistB = await wishlistService.getWishlist(customerB._id);
    expect(wishlistB.items).toHaveLength(0);
  });
});
