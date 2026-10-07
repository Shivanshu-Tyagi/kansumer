// Every factory goes through the real Mongoose model (Model.create), never
// a raw insert — so password hashing, defaults, and validation all run
// exactly as they do outside tests. What each test is actually exercising
// is real service/controller code operating on this real data, not mocks.
const { randomUUID } = require('crypto');

const User = require('../../models/User');
const Admin = require('../../models/Admin');
const Brand = require('../../models/Brand');
const Product = require('../../models/Product');
const Cart = require('../../models/Cart');
const { generateTokens } = require('../../middleware/auth');

let counter = 0;
const unique = (prefix) => `${prefix}-${Date.now()}-${counter++}`;

const createCustomer = async (overrides = {}) => {
  return User.create({
    name: 'Test Customer',
    email: `${unique('customer')}@example.com`,
    password: 'password123',
    role: 'user',
    ...overrides,
  });
};

const createSeller = async (overrides = {}) => {
  return User.create({
    name: 'Test Seller',
    email: `${unique('seller')}@example.com`,
    password: 'password123',
    role: 'seller',
    sellerStatus: 'approved',
    isActive: true,
    businessName: 'Test Seller Co',
    ...overrides,
  });
};

const createAdmin = async (overrides = {}) => {
  return Admin.create({
    name: 'Test Admin',
    email: `${unique('admin')}@example.com`,
    password: 'password123',
    role: 'superadmin',
    ...overrides,
  });
};

const createBrand = async (sellerId, overrides = {}) => {
  const slug = unique('brand');
  return Brand.create({
    seller: sellerId,
    name: 'Test Brand',
    slug,
    verificationStatus: 'verified',
    ...overrides,
  });
};

const createProduct = async ({ seller, brand, ...overrides } = {}) => {
  const slug = unique('product');
  return Product.create({
    title: 'Test Product',
    brand: brand._id,
    shortDescription: 'A test product',
    longDescription: 'A test product used in automated tests.',
    category: 'Test Category',
    sku: unique('SKU').toUpperCase(),
    price: 500,
    stock: 10,
    slug,
    seller: seller._id,
    status: 'approved',
    isActive: true,
    ...overrides,
  });
};

/** Puts one item in the customer's cart, mirroring exactly what orderService.createOrder reads from — a real cart, not a shortcut. */
const addToCart = async (userId, product, quantity = 1) => {
  return Cart.create({
    userId,
    items: [
      {
        productId: product._id,
        quantity,
        price: product.price,
        title: product.title,
        image: product.images?.[0] || '',
      },
    ],
    totalAmount: product.price * quantity,
  });
};

const testShippingAddress = () => ({
  name: 'Test Customer',
  phone: '9999999999',
  street: '1 Test Street',
  city: 'Mumbai',
  state: 'MH',
  zipCode: '400001',
  country: 'India',
});

const tokenFor = (account, source = 'user') => generateTokens(account, source).accessToken;

module.exports = {
  unique,
  randomUUID,
  createCustomer,
  createSeller,
  createAdmin,
  createBrand,
  createProduct,
  addToCart,
  testShippingAddress,
  tokenFor,
};
