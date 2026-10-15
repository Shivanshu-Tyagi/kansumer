const PlatformSettings = require('../models/PlatformSettings');

/**
 * Always returns the one settings row, creating it with defaults on first
 * use. Atomic upsert, not a separate findOne-then-create — this is called
 * from inside orderService.createOrder on every checkout, so on a brand new
 * deployment the very first two concurrent orders would otherwise both find
 * no row and both try to create it, one losing to the unique index with an
 * uncaught E11000 (caught by this suite's own concurrency tests, not a
 * hypothetical).
 */
const getSettings = async () => {
  return PlatformSettings.findOneAndUpdate(
    { singleton: 'default' },
    { $setOnInsert: { singleton: 'default' } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
};

const getSettlementCycleDays = async () => (await getSettings()).settlementCycleDays;
const getTicketFirstResponseHours = async () => (await getSettings()).ticketFirstResponseHours;
const getComplaintSlaHours = async () => (await getSettings()).complaintSlaHours;
const getReturnResponseHours = async () => (await getSettings()).returnResponseHours;
const getRefundResponseHours = async () => (await getSettings()).refundResponseHours;
const getSlaViolationThresholds = async () => {
  const settings = await getSettings();
  return {
    beforeAdminAlert: settings.slaViolationsBeforeAdminAlert,
    beforeFlag: settings.slaViolationsBeforeFlag,
  };
};

const updateSettings = async (updates, adminId) => {
  const settings = await getSettings();
  if (updates.settlementCycleDays !== undefined) {
    settings.settlementCycleDays = updates.settlementCycleDays;
  }
  if (updates.ticketFirstResponseHours !== undefined) {
    settings.ticketFirstResponseHours = updates.ticketFirstResponseHours;
  }
  if (updates.complaintSlaHours !== undefined) {
    settings.complaintSlaHours = updates.complaintSlaHours;
  }
  if (updates.returnResponseHours !== undefined) {
    settings.returnResponseHours = updates.returnResponseHours;
  }
  if (updates.refundResponseHours !== undefined) {
    settings.refundResponseHours = updates.refundResponseHours;
  }
  if (updates.slaViolationsBeforeAdminAlert !== undefined) {
    settings.slaViolationsBeforeAdminAlert = updates.slaViolationsBeforeAdminAlert;
  }
  if (updates.slaViolationsBeforeFlag !== undefined) {
    settings.slaViolationsBeforeFlag = updates.slaViolationsBeforeFlag;
  }
  if (updates.supportEmail !== undefined) {
    settings.supportEmail = updates.supportEmail;
  }
  settings.updatedBy = adminId;
  await settings.save();
  return settings;
};

module.exports = {
  getSettings,
  getSettlementCycleDays,
  getTicketFirstResponseHours,
  getComplaintSlaHours,
  getReturnResponseHours,
  getRefundResponseHours,
  getSlaViolationThresholds,
  updateSettings,
};
