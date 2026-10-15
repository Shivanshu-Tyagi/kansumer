const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config();

const { validateEnv } = require("./config/env");
const connectDB = require("./config/database");
const { runMigrations } = require("./config/migrations");
const slaEnforcement = require("./jobs/slaEnforcement");
const returnSlaEnforcement = require("./jobs/returnSlaEnforcement");
const { errorHandler, notFound } = require("./middleware/errorHandler");
const requestLogger = require("./middleware/requestLogger");
const mongoSanitize = require("./middleware/sanitize");
const { apiLimiter } = require("./middleware/rateLimiters");

const authRoutes = require("./routes/auth");
const productRoutes = require("./routes/products");
const cartRoutes = require("./routes/cart");
const pincodeRoutes = require("./routes/pincode");
const orderRoutes = require("./routes/orders");
const couponRoutes = require("./routes/coupons");
const sellerRoutes = require("./routes/seller");
const statsRoutes = require("./routes/stats");
const categoryRoutes = require("./routes/categories");
const brandRoutes = require("./routes/brands");

validateEnv();

const app = express();
const isProduction = process.env.NODE_ENV === "production";

// Only trust X-Forwarded-* headers when explicitly deployed behind a proxy,
// otherwise clients could spoof their IP to bypass rate limiting.
if (process.env.TRUST_PROXY) {
  const hops = parseInt(process.env.TRUST_PROXY, 10);
  app.set("trust proxy", Number.isFinite(hops) ? hops : process.env.TRUST_PROXY);
}
app.disable("x-powered-by");

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }, // product images are embedded by the SPAs
  contentSecurityPolicy: false, // API only; SPAs set their own CSP
}));

/* ---------------------------- CORS ---------------------------------- */
const configuredOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const corsOptions = {
  origin: (origin, callback) => {
    // Same-origin / server-to-server requests carry no Origin header
    if (!origin) return callback(null, true);
    if (configuredOrigins.includes(origin)) return callback(null, true);
    if (!isProduction && LOCAL_ORIGIN_RE.test(origin)) return callback(null, true);
    return callback(null, false); // no CORS headers -> browser blocks the response
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
};
app.use(cors(corsOptions));

app.use("/api", apiLimiter);

app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "2mb" }));
app.use(express.urlencoded({ extended: true, limit: process.env.JSON_BODY_LIMIT || "2mb" }));
app.use(mongoSanitize);
app.use(requestLogger);

/* ------------------------- Static uploads --------------------------- */
// Product images are public. Seller KYC documents live under
// /uploads/seller-docs and are ONLY served through the authenticated
// GET /api/seller/documents/:filename route.
app.use("/uploads/seller-docs", (req, res) => {
  res.status(404).json({ success: false, message: "Not found" });
});
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    dotfiles: "deny",
    index: false,
    maxAge: "7d",
  }),
);

// A liveness probe alone (always 200) can't tell an orchestrator when this
// instance has lost its database connection and needs to be recycled — 1 is
// mongoose's "connected" readyState (see mongoose.ConnectionStates).
app.get("/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "degraded",
    db: dbConnected ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/pincode", pincodeRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/seller-orders", require("./routes/sellerOrders"));
app.use("/api/returns", require("./routes/returns"));
app.use("/api/seller/returns", require("./routes/sellerReturns"));
app.use("/api/complaints", require("./routes/complaints"));
app.use("/api/seller/complaints", require("./routes/sellerComplaints"));
app.use("/api/seller/tickets", require("./routes/sellerTickets"));
app.use("/api/admin/tickets", require("./routes/adminTickets"));
app.use("/api/coupons", couponRoutes);
app.use("/api/seller/coupons", require("./routes/sellerCoupons"));
app.use("/api/seller/reviews", require("./routes/sellerReviews"));
app.use("/api/seller", sellerRoutes);
app.use("/api/wishlist", require("./routes/wishlist"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/users", require("./routes/users"));
app.use("/api/tax", require("./routes/tax"));
app.use("/api/reviews", require("./routes/reviews"));
app.use("/api/stats", statsRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/collections", require("./routes/collections"));
app.use("/api/search", require("./routes/search"));
app.use("/api/brand-leads", require("./routes/brandLeads"));
app.use("/api/upload", require("./routes/upload"));
app.use("/api/integrations", require("./routes/integrations"));
app.use("/api/settings", require("./routes/platformSettings"));
app.use("/api/admin/settlements", require("./routes/settlements"));
app.use("/api/webhooks", require("./routes/webhooks"));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await runMigrations();

    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    });

    // First real background jobs in this codebase — settlement cycles are
    // still deliberately cron-free. dispatch SLA needed actual proactive
    // enforcement, not just a flag; return/refund SLA later got the same
    // treatment once the post-order-lifecycle audit found nobody was ever
    // notified about a stuck return or an overdue refund (see
    // jobs/returnSlaEnforcement.js).
    slaEnforcement.start();
    returnSlaEnforcement.start();

    // Let in-flight requests finish before the process exits — a process
    // manager (PM2/systemd/Docker/k8s) sends SIGTERM on every deploy and
    // restart, and without this a request mid-flight is simply dropped.
    let shuttingDown = false;
    const shutdown = (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} received, shutting down gracefully...`);
      slaEnforcement.stop();
      returnSlaEnforcement.stop();
      server.close(async () => {
        try {
          await mongoose.connection.close();
          console.log("Shutdown complete.");
          process.exit(0);
        } catch (err) {
          console.error("Error during shutdown:", err);
          process.exit(1);
        }
      });
      // Don't hang forever if something (a stuck connection, a runaway
      // request) never lets server.close()'s callback fire.
      setTimeout(() => {
        console.error("Forced shutdown after timeout.");
        process.exit(1);
      }, 10_000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

// A bug that throws outside any request handler (e.g. in a timer or an
// unawaited promise) would otherwise crash with Node's default, unlogged
// stack trace, or in the unhandledRejection case, nothing at all pre-v15.
// Logging first, then exiting, lets a process manager restart into a known
// clean state instead of continuing on possibly-corrupted state.
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  process.exit(1);
});

if (require.main === module) {
  startServer();
}

module.exports = app;
