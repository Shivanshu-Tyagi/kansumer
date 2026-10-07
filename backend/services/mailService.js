const axios = require('axios');
const IntegrationSetting = require('../models/IntegrationSetting');
const { encrypt, decrypt, hint } = require('../utils/secretBox');
const { renderEmail, renderString } = require('../templates/email/render');
const { TEMPLATES, GROUPS, byKey } = require('../templates/email');

/**
 * Transactional email via ZeptoMail (https://www.zoho.com/zeptomail/).
 *
 * Settings live in the IntegrationSetting document with key "mail" (managed
 * from Admin → Integrations). Environment variables ZEPTO_MAIL_* act as
 * defaults for anything not configured in the database.
 *
 * Sending never throws into business flows: `notify()` resolves with a
 * { sent, reason } object and logs failures.
 */

const SETTINGS_KEY = 'mail';
const PROVIDER = 'zeptomail';
const CACHE_TTL_MS = 30 * 1000;
const HOST_RE = /^api\.zeptomail\.[a-z.]{2,10}$/i;
const DEFAULT_HOST = 'api.zeptomail.in';
const DEFAULT_BRAND = 'KANSUMER';

let cache = { at: 0, value: null };
const invalidateCache = () => {
  cache = { at: 0, value: null };
};

const envDefaults = () => ({
  apiKey: process.env.ZEPTO_MAIL_API_KEY || '',
  host: process.env.ZEPTO_MAIL_HOST || DEFAULT_HOST,
  fromAddress: process.env.ZEPTO_MAIL_FROM_ADDRESS || '',
  fromName: process.env.ZEPTO_MAIL_FROM_NAME || DEFAULT_BRAND,
  adminEmail: process.env.ZEPTO_MAIL_ADMIN_EMAIL || '',
});

const normalizeApiKey = (key) => String(key || '').trim().replace(/^Zoho-enczapikey\s+/i, '');

const defaultNotifications = () =>
  Object.fromEntries(TEMPLATES.map((t) => [t.key, t.defaultEnabled !== false]));

/** Fully resolved settings (including the plain API key) for internal use. */
const getSettings = async () => {
  if (cache.value && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;

  const env = envDefaults();
  const doc = await IntegrationSetting.findOne({ key: SETTINGS_KEY }).lean();
  const cfg = (doc && doc.config) || {};

  let apiKey = '';
  let apiKeySource = 'none';
  let apiKeyUnreadable = false;
  if (cfg.apiKey) {
    const plain = decrypt(cfg.apiKey);
    if (plain) {
      apiKey = plain;
      apiKeySource = 'database';
    } else {
      apiKeyUnreadable = true;
    }
  }
  if (!apiKey && env.apiKey) {
    apiKey = normalizeApiKey(env.apiKey);
    apiKeySource = 'env';
  }

  const notifications = { ...defaultNotifications() };
  if (doc && doc.notifications) {
    const stored = doc.notifications instanceof Map ? Object.fromEntries(doc.notifications) : doc.notifications;
    Object.keys(stored || {}).forEach((k) => {
      if (k in notifications && !(byKey[k] && byKey[k].locked)) notifications[k] = !!stored[k];
    });
  }

  const value = {
    exists: !!doc,
    enabled: !!(doc && doc.enabled),
    provider: (doc && doc.provider) || PROVIDER,
    host: cfg.host || env.host || DEFAULT_HOST,
    fromAddress: cfg.fromAddress || env.fromAddress || '',
    fromName: cfg.fromName || env.fromName || DEFAULT_BRAND,
    adminEmail: cfg.adminEmail || env.adminEmail || '',
    supportEmail: cfg.supportEmail || '',
    storefrontUrl: cfg.storefrontUrl || '',
    sellerPortalUrl: cfg.sellerPortalUrl || '',
    adminUrl: cfg.adminUrl || '',
    apiKey,
    apiKeySource,
    apiKeyUnreadable,
    notifications,
    lastTest: (doc && doc.lastTest) || null,
    updatedAt: doc ? doc.updatedAt : null,
  };

  cache = { at: Date.now(), value };
  return value;
};

/** Safe representation for the admin UI (no secrets). */
const getPublicSettings = async () => {
  const s = await getSettings();
  return {
    provider: s.provider,
    providers: [
      { id: 'zeptomail', name: 'ZeptoMail', available: true, docs: 'https://www.zoho.com/zeptomail/help/api/email-sending.html' },
      { id: 'smtp', name: 'SMTP', available: false },
      { id: 'sendgrid', name: 'SendGrid', available: false },
    ],
    enabled: s.enabled,
    host: s.host,
    fromAddress: s.fromAddress,
    fromName: s.fromName,
    adminEmail: s.adminEmail,
    supportEmail: s.supportEmail,
    storefrontUrl: s.storefrontUrl,
    sellerPortalUrl: s.sellerPortalUrl,
    adminUrl: s.adminUrl,
    apiKey: {
      configured: !!s.apiKey,
      hint: s.apiKey ? hint(s.apiKey) : '',
      source: s.apiKeySource,
      unreadable: s.apiKeyUnreadable,
    },
    ready: !!(s.apiKey && s.fromAddress && s.host),
    notifications: s.notifications,
    catalog: TEMPLATES.map(({ sample, ...t }) => t),
    groups: GROUPS,
    lastTest: s.lastTest,
    updatedAt: s.updatedAt,
  };
};

const saveSettings = async (input, adminId) => {
  const doc = (await IntegrationSetting.findOne({ key: SETTINGS_KEY })) ||
    new IntegrationSetting({ key: SETTINGS_KEY, provider: PROVIDER, config: {} });

  const config = { ...(doc.config || {}) };

  if (input.apiKey !== undefined) {
    const key = normalizeApiKey(input.apiKey);
    if (key) config.apiKey = encrypt(key);
  }
  if (input.clearApiKey === true) delete config.apiKey;

  if (input.host !== undefined) {
    const host = String(input.host).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!HOST_RE.test(host)) {
      const err = new Error('Host must be a ZeptoMail API host such as api.zeptomail.in or api.zeptomail.com');
      err.statusCode = 400;
      throw err;
    }
    config.host = host;
  }

  ['fromAddress', 'fromName', 'adminEmail', 'supportEmail', 'storefrontUrl', 'sellerPortalUrl', 'adminUrl'].forEach((f) => {
    if (input[f] !== undefined) config[f] = String(input[f] || '').trim();
  });
  ['storefrontUrl', 'sellerPortalUrl', 'adminUrl'].forEach((f) => {
    if (config[f]) config[f] = config[f].replace(/\/+$/, '');
  });

  doc.provider = PROVIDER;
  doc.config = config;
  doc.markModified('config');
  if (input.enabled !== undefined) doc.enabled = !!input.enabled;

  if (input.notifications && typeof input.notifications === 'object') {
    Object.keys(input.notifications).forEach((k) => {
      if (byKey[k]) doc.notifications.set(k, !!input.notifications[k]);
    });
  }

  doc.updatedBy = adminId;
  await doc.save();
  invalidateCache();
  return getPublicSettings();
};

/* ----------------------------- sending ----------------------------- */

const sendRaw = async ({ to, toName, subject, html, text }, settings) => {
  const s = settings || (await getSettings());
  if (!s.apiKey) throw new Error('ZeptoMail API key is not configured');
  if (!s.fromAddress) throw new Error('Sender address is not configured');
  if (!HOST_RE.test(s.host)) throw new Error('Invalid ZeptoMail host');

  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) throw new Error('No recipient');

  const payload = {
    from: { address: s.fromAddress, name: s.fromName || DEFAULT_BRAND },
    to: recipients.map((address) => ({ email_address: { address, name: toName || undefined } })),
    subject,
    htmlbody: html,
    textbody: text,
  };

  const res = await axios.post(`https://${s.host}/v1.1/email`, payload, {
    headers: {
      Authorization: `Zoho-enczapikey ${s.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: 15000,
  });
  return res.data;
};

const describeError = (error) => {
  const data = error.response && error.response.data;
  if (data) {
    const detail = data.error && Array.isArray(data.error.details) && data.error.details[0];
    const msg = (detail && detail.message) || (data.error && data.error.message) || data.message;
    if (msg) return `${msg}${detail && detail.target ? ` (${detail.target})` : ''}`;
    return JSON.stringify(data).slice(0, 300);
  }
  return error.message || 'Unknown error';
};

const baseContext = (s) => ({
  brand: s.fromName || DEFAULT_BRAND,
  supportEmail: s.supportEmail || '',
  storefrontUrl: s.storefrontUrl || '',
  sellerPortalUrl: s.sellerPortalUrl || '',
  adminUrl: s.adminUrl || '',
});

/** Render a template (used for sending and for admin previews). */
const renderTemplate = async (key, data, settings) => {
  const tpl = byKey[key];
  if (!tpl) throw new Error(`Unknown email template: ${key}`);
  const s = settings || (await getSettings());
  const ctx = { ...baseContext(s), ...data };
  const subject = renderString(tpl.subject, ctx).replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const { html, text } = renderEmail(tpl.template, { ...ctx, subject });
  return { subject, html, text };
};

/**
 * Send a notification if mail is enabled and the event is switched on.
 * Resolves with { sent: boolean, reason?: string } and never rejects.
 */
const notify = async (key, { to, toName, data = {} } = {}) => {
  try {
    const tpl = byKey[key];
    if (!tpl) return { sent: false, reason: 'unknown-template' };
    const s = await getSettings();
    if (!s.enabled) return { sent: false, reason: 'mail-disabled' };
    if (!tpl.locked && !s.notifications[key]) return { sent: false, reason: 'notification-off' };

    const recipient = tpl.group === 'admin' ? s.adminEmail : to;
    if (!recipient) return { sent: false, reason: 'no-recipient' };

    const { subject, html, text } = await renderTemplate(key, data, s);
    await sendRaw({ to: recipient, toName, subject, html, text }, s);
    return { sent: true };
  } catch (error) {
    console.error(`[mail] failed to send "${key}": ${describeError(error)}`);
    return { sent: false, reason: describeError(error) };
  }
};

/** Fire-and-forget wrapper for request handlers. */
const notifyAsync = (key, opts) => {
  notify(key, opts).catch(() => {});
};

const sendTestEmail = async (to, adminId) => {
  const s = await getSettings();
  const now = new Date();
  let result;
  try {
    const { subject, html, text } = await renderTemplate(
      'test_email',
      {
        sentAt: now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        fromName: s.fromName,
        fromAddress: s.fromAddress,
        host: s.host,
      },
      s,
    );
    await sendRaw({ to, subject, html, text }, s);
    result = { at: now, ok: true, message: 'Test email delivered to ZeptoMail', to };
  } catch (error) {
    result = { at: now, ok: false, message: describeError(error), to };
  }

  await IntegrationSetting.updateOne(
    { key: SETTINGS_KEY },
    { $set: { lastTest: result, updatedBy: adminId }, $setOnInsert: { provider: PROVIDER, config: {} } },
    { upsert: true },
  );
  invalidateCache();
  return result;
};

/* ------------------------- context builders ------------------------ */

const money = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const formatDate = (d) =>
  new Date(d || Date.now()).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const PAYMENT_LABELS = { cod: 'Cash on delivery', online: 'Online payment', card: 'Card' };

/**
 * Shared template data for an Order document (optionally limited to some
 * items). Tracking/delivery are per-seller now (see models/SellerOrder.js),
 * so pass them explicitly via `meta` when the email concerns one seller's
 * shipment rather than reading them off the order itself.
 */
const orderContext = (order, items, meta = {}) => {
  const list = (items || order.items || []).map((it) => ({
    title: it.productTitle || it.title || 'Item',
    quantity: it.quantity,
    price: money(it.price),
    total: money(it.total !== undefined ? it.total : it.price * it.quantity),
  }));
  return {
    order: {
      orderNumber: order.orderNumber,
      date: formatDate(order.createdAt),
      paymentMethodLabel: PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod || '',
      isPaid: order.paymentStatus === 'paid',
      totalAmount: money(order.totalAmount),
      discountAmount: order.discountAmount ? money(order.discountAmount) : '',
      couponCode: order.couponCode || '',
      shippingCost: money(order.shippingCost),
      finalAmount: money(order.finalAmount),
      trackingId: meta.trackingId || '',
      deliveredAt: meta.deliveredAt ? formatDate(meta.deliveredAt) : formatDate(),
    },
    items: list,
    address: order.shippingAddress ? { ...(order.shippingAddress.toObject ? order.shippingAddress.toObject() : order.shippingAddress) } : null,
  };
};

module.exports = {
  getSettings,
  getPublicSettings,
  saveSettings,
  sendRaw,
  renderTemplate,
  notify,
  notifyAsync,
  sendTestEmail,
  orderContext,
  money,
  invalidateCache,
  TEMPLATES,
};
