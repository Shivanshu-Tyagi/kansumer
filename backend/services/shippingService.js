const axios = require('axios');

const SHIPROCKET_API_URL = process.env.SHIPROCKET_URL || 'https://api.shiprocket.in/v1/external';

// Shiprocket's login token is valid for ~10 days; hitting /auth/login on
// every single API call (as this used to do) burns a login attempt per
// request for no reason and risks tripping their rate limit. Cached with a
// safety margin so a near-expiry token never gets used for a real call.
const TOKEN_TTL_MS = 9 * 24 * 60 * 60 * 1000;
let tokenCache = { token: null, expiresAt: 0 };

const getAuthToken = async () => {
  if (tokenCache.token && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }
  try {
    const response = await axios.post(`${SHIPROCKET_API_URL}/auth/login`, {
      email: process.env.SHIPROCKET_EMAIL,
      password: process.env.SHIPROCKET_PASSWORD
    });
    tokenCache = { token: response.data.token, expiresAt: Date.now() + TOKEN_TTL_MS };
    return tokenCache.token;
  } catch (error) {
    console.error('Shiprocket auth error:', error.response?.data || error.message);
    throw new Error('Failed to authenticate with Shiprocket');
  }
};

/**
 * `pickupLocationName` must exactly match a pickup location nickname already
 * registered in the platform's Shiprocket account (Settings > Pickup
 * Addresses on their dashboard, or the /settings/company/addpickup API this
 * codebase doesn't call yet). A seller's SellerProfile.pickupLocations entry
 * is NOT automatically synced there — this is a single central Shiprocket
 * account shared by every seller, not one account per seller, so registering
 * a new pickup address in Shiprocket is currently a manual ops step whenever
 * a seller adds a location they intend to actually ship from. Falls back to
 * 'Primary' (a placeholder nickname) if the seller has no location on file.
 */
const createShipment = async (order, address, pickupLocationName) => {
  try {
    const token = await getAuthToken();

    const shipmentData = {
      order_id: order.orderNumber,
      order_date: new Date(order.createdAt).toISOString().split('T')[0],
      pickup_location: pickupLocationName || 'Primary',
      channel_id: '',
      billing_customer_name: address.name,
      billing_last_name: '',
      billing_address: address.street,
      billing_address_2: '',
      billing_city: address.city,
      billing_state: address.state,
      billing_country: address.country || 'India',
      billing_zip: address.zipCode,
      billing_phone: address.phone,
      billing_email: '',
      shipping_is_billing: true,
      shipping_customer_name: address.name,
      shipping_last_name: '',
      shipping_address: address.street,
      shipping_address_2: '',
      shipping_city: address.city,
      shipping_state: address.state,
      shipping_country: address.country || 'India',
      shipping_zip: address.zipCode,
      shipping_phone: address.phone,
      shipping_email: '',
      order_items: order.items.map(item => ({
        name: item.productTitle,
        sku: item.productId?.toString() || 'SKU',
        units: item.quantity,
        selling_price: item.price,
        discount: 0,
        tax: 0,
        hsn: ''
      })),
      payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
      total_weight: order.items.reduce((total, item) => total + (item.quantity * 0.5), 1),
      length: 10,
      breadth: 10,
      height: 10,
      is_cod: order.paymentMethod === 'cod' ? 1 : 0
    };

    const response = await axios.post(`${SHIPROCKET_API_URL}/shipments/create/order`, shipmentData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Shiprocket create shipment error:', error.response?.data || error.message);
    throw new Error('Failed to create shipment');
  }
};

/**
 * Books a real reverse pickup with Shiprocket — the courier collects from
 * the CUSTOMER's address and delivers to the SELLER's pickup location
 * (addresses swapped from a forward shipment). NOTE: modeled on Shiprocket's
 * documented "Create Return Order" endpoint shape, not verified against a
 * live account — the field names here are the first thing to check if this
 * starts failing against a real Shiprocket account.
 */
const createReturnShipment = async (returnCase, order, pickupLocationName) => {
  try {
    const token = await getAuthToken();
    const address = order.shippingAddress;

    const shipmentData = {
      order_id: `RET-${String(returnCase._id).slice(-8)}`,
      order_date: new Date(returnCase.sellerDecision?.decidedAt || returnCase.createdAt).toISOString().split('T')[0],
      pickup_customer_name: address.name,
      pickup_last_name: '',
      pickup_address: address.street,
      pickup_city: address.city,
      pickup_state: address.state,
      pickup_country: address.country || 'India',
      pickup_pincode: address.zipCode,
      pickup_phone: address.phone,
      pickup_email: '',
      shipping_customer_name: order.shippingAddress?.name || '',
      // The item comes BACK to the seller's own pickup location, which is
      // the "return to" address for this reverse shipment.
      return_pickup_location: pickupLocationName || 'Primary',
      order_items: [
        {
          name: 'Returned item',
          sku: 'RETURN',
          units: 1,
          selling_price: returnCase.refundAmount || 0,
          discount: 0,
          tax: 0,
          hsn: '',
        },
      ],
      payment_method: 'Prepaid',
      total_weight: 1,
      length: 10,
      breadth: 10,
      height: 10,
    };

    const response = await axios.post(`${SHIPROCKET_API_URL}/orders/create/return`, shipmentData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Shiprocket create return shipment error:', error.response?.data || error.message);
    throw new Error('Failed to schedule return pickup');
  }
};

/**
 * Shipment creation alone never gets a courier assigned — this is the
 * separate call that actually books a pickup and returns an AWB. Without
 * it, a "created" shipment sits unassigned forever; this was previously
 * missing entirely, so no order placed through this codebase could actually
 * be picked up. `courierId` is optional — omitted, Shiprocket auto-selects
 * its recommended courier for the route.
 */
const assignAWB = async (shipmentId, courierId = null) => {
  try {
    const token = await getAuthToken();
    const body = courierId ? { shipment_id: shipmentId, courier_id: courierId } : { shipment_id: shipmentId };

    const response = await axios.post(`${SHIPROCKET_API_URL}/courier/assign/awb`, body, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    const data = response.data?.response?.data || response.data?.data || {};
    return {
      awb: data.awb_code || null,
      courierName: data.courier_name || null,
      trackingUrl: data.awb_code ? `https://shiprocket.co/tracking/${data.awb_code}` : null,
      raw: response.data,
    };
  } catch (error) {
    console.error('Shiprocket AWB assignment error:', error.response?.data || error.message);
    // Not fatal to the caller — a shipment can exist without an AWB yet
    // (e.g. no courier currently serviceable for that pincode); the seller
    // can retry assignment later rather than the whole shipment failing.
    return { awb: null, courierName: null, trackingUrl: null, error: error.message };
  }
};

const trackShipment = async (shipmentId) => {
  try {
    const token = await getAuthToken();

    const response = await axios.get(`${SHIPROCKET_API_URL}/shipments/${shipmentId}/track`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    return response.data;
  } catch (error) {
    console.error('Shiprocket track error:', error.response?.data || error.message);
    throw new Error('Failed to track shipment');
  }
};

const cancelShipment = async (shipmentId) => {
  try {
    const token = await getAuthToken();

    const response = await axios.post(`${SHIPROCKET_API_URL}/shipments/cancel`, {
      shipment_id: shipmentId
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Shiprocket cancel error:', error.response?.data || error.message);
    throw new Error('Failed to cancel shipment');
  }
};

module.exports = {
  createShipment,
  createReturnShipment,
  assignAWB,
  trackShipment,
  cancelShipment
};
