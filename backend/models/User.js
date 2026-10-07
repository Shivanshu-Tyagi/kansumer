const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

// One entry in a customer's saved address book (checkout / account >
// addresses). Deliberately separate from the legacy single embedded
// `address` field below, which stays untouched for backward compatibility
// with existing readers (e.g. admin user views) — see userService-style
// address endpoints in authController/authService for how these are
// managed, including the "exactly one isDefault" invariant.
const addressSchema = new mongoose.Schema({
  label: {
    type: String,
    trim: true,
  },
  street: String,
  city: String,
  state: String,
  zipCode: String,
  country: { type: String, default: "India" },
  isDefault: {
    type: Boolean,
    default: false,
  },
});

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
      select: false,
    },
    phone: {
      type: String,
      trim: true,
    },
    avatar: {
      type: String,
    },
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: { type: String, default: "India" },
    },
    // Multi-address book for checkout (see addressSchema above). Additive
    // alongside `address` above — not a replacement, not migrated from it.
    addresses: {
      type: [addressSchema],
      default: [],
    },
    role: {
      type: String,
      enum: ["user", "admin", "seller"],
      default: "user",
    },
    businessName: {
      type: String,
      trim: true,
    },
    sellerStatus: {
      type: String,
      enum: ["pending", "approved", "blocked"],
      default: "pending",
    },
    rating: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerifiedAt: {
      type: Date,
    },
    passwordChangedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// The admin Users/Sellers list (GET /api/users?role=) and dashboard counts
// (statsController) both filter on role alone or sort newest-first within it.
userSchema.index({ role: 1, createdAt: -1 });

module.exports = mongoose.model("User", userSchema);
