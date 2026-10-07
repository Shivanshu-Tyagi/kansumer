// Process-manager config for running the backend without Docker (bare
// metal / a VM). Requires PM2 (`npm install -g pm2`, not a project
// dependency since it manages the process from outside it).
//
// Usage:
//   pm2 start ecosystem.config.js --env production
//   pm2 logs dupertech-backend
//   pm2 reload dupertech-backend   # zero-downtime reload
//   pm2 stop dupertech-backend
module.exports = {
  apps: [
    {
      name: 'dupertech-backend',
      script: 'index.js',
      cwd: __dirname,
      instances: 1,
      // Cluster mode would need every stateful piece (the SLA cron in
      // jobs/slaEnforcement.js, in particular) to guard against running
      // once per worker instead of once per deploy — not done here, so
      // this stays a single fork-mode instance rather than `exec_mode:
      // 'cluster'`. Scale out with multiple hosts/containers behind a load
      // balancer instead, each running one instance.
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '30s',
      watch: false,
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
