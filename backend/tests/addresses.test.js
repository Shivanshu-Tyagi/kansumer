const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const authService = require('../services/authService');
const { createCustomer, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const sampleAddress = (overrides = {}) => ({
  label: 'Home',
  street: '1 Test Street',
  city: 'Mumbai',
  state: 'MH',
  zipCode: '400001',
  country: 'India',
  ...overrides,
});

describe('authService address book', () => {
  it('auto-defaults the first address regardless of what was passed', async () => {
    const customer = await createCustomer();

    const address = await authService.addAddress(customer._id, sampleAddress({ isDefault: false }));

    expect(address.isDefault).toBe(true);
  });

  it('does not change the default when a second address is added', async () => {
    const customer = await createCustomer();
    const first = await authService.addAddress(customer._id, sampleAddress({ label: 'Home' }));
    await authService.addAddress(customer._id, sampleAddress({ label: 'Work' }));

    const addresses = await authService.listAddresses(customer._id);
    const defaults = addresses.filter((a) => a.isDefault);

    expect(defaults).toHaveLength(1);
    expect(String(defaults[0]._id)).toBe(String(first._id));
  });

  it('setting a new default unsets the old one', async () => {
    const customer = await createCustomer();
    const first = await authService.addAddress(customer._id, sampleAddress({ label: 'Home' }));
    const second = await authService.addAddress(customer._id, sampleAddress({ label: 'Work' }));

    const addresses = await authService.setDefaultAddress(customer._id, second._id);

    const byId = (id) => addresses.find((a) => String(a._id) === String(id));
    expect(byId(second._id).isDefault).toBe(true);
    expect(byId(first._id).isDefault).toBe(false);
  });

  it('leaves exactly one default under two truly concurrent setDefault calls', async () => {
    const customer = await createCustomer();
    const first = await authService.addAddress(customer._id, sampleAddress({ label: 'Home' }));
    const second = await authService.addAddress(customer._id, sampleAddress({ label: 'Work' }));

    // Two racing "make me the default" requests for two different addresses
    // on the same user — the atomic arrayFilters update in
    // authService.setDefaultAddress must serialize these so exactly one
    // address ends up default, never zero and never two.
    await Promise.all([
      authService.setDefaultAddress(customer._id, first._id),
      authService.setDefaultAddress(customer._id, second._id),
    ]);

    const addresses = await authService.listAddresses(customer._id);
    const defaults = addresses.filter((a) => a.isDefault);
    expect(defaults).toHaveLength(1);
  });

  it('promotes another address to default when the default is deleted', async () => {
    const customer = await createCustomer();
    const first = await authService.addAddress(customer._id, sampleAddress({ label: 'Home' }));
    const second = await authService.addAddress(customer._id, sampleAddress({ label: 'Work' }));

    const addresses = await authService.deleteAddress(customer._id, first._id);

    expect(addresses).toHaveLength(1);
    expect(String(addresses[0]._id)).toBe(String(second._id));
    expect(addresses[0].isDefault).toBe(true);
  });

  it('does not change the default when a non-default address is deleted', async () => {
    const customer = await createCustomer();
    const first = await authService.addAddress(customer._id, sampleAddress({ label: 'Home' }));
    const second = await authService.addAddress(customer._id, sampleAddress({ label: 'Work' }));

    const addresses = await authService.deleteAddress(customer._id, second._id);

    expect(addresses).toHaveLength(1);
    expect(String(addresses[0]._id)).toBe(String(first._id));
    expect(addresses[0].isDefault).toBe(true);
  });
});

describe('address book routes', () => {
  it('requires a valid token', async () => {
    const res = await request(app).get('/api/auth/addresses');
    expect(res.status).toBe(401);
  });

  it('adds and lists addresses for the authenticated user', async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer);

    const addRes = await request(app)
      .post('/api/auth/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleAddress());

    expect(addRes.status).toBe(201);
    expect(addRes.body.success).toBe(true);
    expect(addRes.body.data.isDefault).toBe(true);

    const listRes = await request(app)
      .get('/api/auth/addresses')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
  });

  it('rejects an add missing required fields', async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer);

    const res = await request(app)
      .post('/api/auth/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Home' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('one user cannot read, edit or delete another user\'s address', async () => {
    const owner = await createCustomer();
    const stranger = await createCustomer();
    const strangerToken = tokenFor(stranger);

    const owned = await authService.addAddress(owner._id, sampleAddress());

    const updateRes = await request(app)
      .put(`/api/auth/addresses/${owned._id}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .send({ city: 'Delhi' });
    expect(updateRes.status).toBe(404);

    const deleteRes = await request(app)
      .delete(`/api/auth/addresses/${owned._id}`)
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(deleteRes.status).toBe(404);

    const defaultRes = await request(app)
      .patch(`/api/auth/addresses/${owned._id}/default`)
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(defaultRes.status).toBe(404);

    // The owner's address is untouched by all of the above.
    const stillThere = await authService.listAddresses(owner._id);
    expect(stillThere).toHaveLength(1);
    expect(stillThere[0].city).toBe('Mumbai');
  });

  it('updates an owned address', async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer);
    const address = await authService.addAddress(customer._id, sampleAddress());

    const res = await request(app)
      .put(`/api/auth/addresses/${address._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ city: 'Pune' });

    expect(res.status).toBe(200);
    expect(res.body.data.city).toBe('Pune');
  });
});
