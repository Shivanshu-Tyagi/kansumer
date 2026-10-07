/**
 * Computes how much of the seller onboarding is complete.
 *
 * Each step lists the fields it needs. A step is complete when none of its
 * required fields are missing. The overall percent is the weighted sum of
 * completed steps (weights add up to 100). The same structure is returned to
 * the seller panel so the progress bar and the stepper agree with the server.
 */

const has = (v) => {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "boolean") return v === true;
  return true;
};

const COMPANY_TYPES = ["private_limited", "public_limited"];
const MULTI_MEMBER_TYPES = ["partnership", "llp", ...COMPANY_TYPES];

const STEP_DEFINITIONS = [
  {
    key: "contact",
    label: "Contact Details",
    weight: 10,
    missing: (p) => {
      const c = p.contact || {};
      const m = [];
      if (!has(c.name)) m.push("Seller / contact name");
      if (!has(c.mobile)) m.push("Mobile number");
      if (!has(c.email)) m.push("Email address");
      return m;
    },
  },
  {
    key: "business",
    label: "Business Details",
    weight: 15,
    missing: (p) => {
      const b = p.business || {};
      const m = [];
      if (!has(b.type)) {
        m.push("Business type");
        return m;
      }
      if (!has(b.legalName))
        m.push(b.type === "individual" ? "Full name" : "Business / legal name");
      if (!has(b.displayName)) m.push("Trade / display name");
      if (COMPANY_TYPES.includes(b.type) && !has(b.cin)) m.push("CIN");
      if (b.type === "llp" && !has(b.cin)) m.push("LLPIN");
      if (MULTI_MEMBER_TYPES.includes(b.type)) {
        const sig = b.authorizedSignatory || {};
        if (!has(sig.name) || !has(sig.mobile))
          m.push("Authorized signatory (name & mobile)");
        const members = (b.members || []).filter((x) => has(x && x.name));
        if (members.length === 0) {
          m.push(
            COMPANY_TYPES.includes(b.type)
              ? "At least one director"
              : b.type === "llp"
                ? "At least one designated partner"
                : "At least one partner",
          );
        }
      }
      return m;
    },
  },
  {
    key: "tax",
    label: "GSTIN & PAN",
    weight: 15,
    missing: (p) => {
      const t = p.tax || {};
      const b = p.business || {};
      const m = [];
      if (!has(t.pan)) m.push("PAN");
      if (!has(t.panName)) m.push("Name as on PAN");
      if (!t.gstExempt) {
        if (!has(t.gstin)) m.push("GSTIN");
        if (!has(t.gstRegisteredName)) m.push("GST registered business name");
        if (!has(t.gstRegisteredAddress)) m.push("GST registered address");
      } else if (!has(t.gstExemptReason)) {
        m.push("Reason for GST exemption");
      }
      if (MULTI_MEMBER_TYPES.includes(b.type) && !has(t.businessPan))
        m.push("Business PAN");
      return m;
    },
  },
  {
    key: "registeredAddress",
    label: "Registered Address",
    weight: 10,
    missing: (p) => {
      const a = p.registeredAddress || {};
      const m = [];
      if (!has(a.line1)) m.push("Address line 1");
      if (!has(a.city)) m.push("City");
      if (!has(a.state)) m.push("State");
      if (!has(a.pincode)) m.push("Pincode");
      return m;
    },
  },
  {
    key: "pickupLocations",
    label: "Pickup Locations",
    weight: 15,
    missing: (p) => {
      const locs = (p.pickupLocations || []).filter((l) => l && l.isActive !== false);
      if (locs.length === 0) return ["At least one pickup location"];
      const m = [];
      locs.forEach((l) => {
        const bad = [];
        if (!has(l.contactPerson)) bad.push("contact person");
        if (!has(l.mobile)) bad.push("mobile");
        if (!has(l.addressLine1)) bad.push("address");
        if (!has(l.city)) bad.push("city");
        if (!has(l.state)) bad.push("state");
        if (!has(l.pincode)) bad.push("pincode");
        if (bad.length) m.push(`${l.name || "Location"}: ${bad.join(", ")}`);
      });
      return m;
    },
  },
  {
    key: "bank",
    label: "Bank Details",
    weight: 15,
    missing: (p) => {
      const b = p.bank || {};
      const d = p.documents || {};
      const m = [];
      if (!has(b.accountHolderName)) m.push("Account holder name");
      if (!has(b.bankName)) m.push("Bank name");
      if (!has(b.accountNumber)) m.push("Account number");
      if (!has(b.ifsc)) m.push("IFSC code");
      if (!has(b.accountType)) m.push("Account type");
      if (!has(d.cancelledCheque)) m.push("Cancelled cheque upload");
      return m;
    },
  },
  {
    key: "documents",
    label: "Documents & Signature",
    weight: 10,
    missing: (p) => {
      const d = p.documents || {};
      const t = p.tax || {};
      const m = [];
      if (!has(d.panDocument)) m.push("PAN card upload");
      if (!t.gstExempt && !has(d.gstCertificate)) m.push("GST certificate upload");
      if (!has(d.signature)) m.push("Signature upload");
      return m;
    },
  },
  {
    key: "grievanceOfficer",
    label: "Grievance Officer",
    weight: 5,
    missing: (p) => {
      const g = p.grievanceOfficer || {};
      const m = [];
      if (!has(g.name)) m.push("Officer name");
      if (!has(g.email)) m.push("Officer email");
      if (!has(g.mobile)) m.push("Officer mobile");
      return m;
    },
  },
  {
    key: "agreement",
    label: "Agreement & SLA",
    weight: 5,
    missing: (p) => {
      const a = p.agreement || {};
      const s = a.sla || {};
      const m = [];
      if (!has(a.acceptedTerms)) m.push("Accept Terms of Use");
      if (!has(a.acceptedSellerAgreement)) m.push("Accept Seller Agreement");
      if (s.dispatchTimeDays === undefined || s.dispatchTimeDays === null)
        m.push("Dispatch SLA (days)");
      if (s.returnWindowDays === undefined || s.returnWindowDays === null)
        m.push("Return window (days)");
      return m;
    },
  },
];

/**
 * @param {object} profile - a SellerProfile document or plain object
 * @returns {{ percent:number, isComplete:boolean, completedSteps:string[], steps:Array }}
 */
const computeOnboardingProgress = (profile) => {
  const p = profile && typeof profile.toObject === "function" ? profile.toObject() : profile || {};

  const steps = STEP_DEFINITIONS.map((def) => {
    const missing = def.missing(p);
    return {
      key: def.key,
      label: def.label,
      weight: def.weight,
      complete: missing.length === 0,
      missing,
    };
  });

  const percent = steps.reduce((sum, s) => sum + (s.complete ? s.weight : 0), 0);
  const completedSteps = steps.filter((s) => s.complete).map((s) => s.key);

  return {
    percent,
    isComplete: percent >= 100,
    completedSteps,
    totalSteps: steps.length,
    completedCount: completedSteps.length,
    steps,
  };
};

module.exports = { computeOnboardingProgress, STEP_DEFINITIONS };
