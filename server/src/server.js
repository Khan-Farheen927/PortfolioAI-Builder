import { createApp } from './app.js';
import { env, isCheckoutConfigured, isDevUpgradeEnabled } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { isAiEnabled } from './services/geminiService.js';
import { ensureConfiguredAdminBootstrap } from './services/adminBootstrapService.js';

const start = async () => {
  try {
    await connectDatabase();
    await ensureConfiguredAdminBootstrap();
  } catch (error) {
    console.error('[startup] Could not connect to MongoDB:', error.message);
    process.exit(1);
  }

  const app = createApp();
  const bindHost = process.env.HOST || '0.0.0.0';
  const server = app.listen(env.port, bindHost, () => {
    console.log(`[startup] PortiAI API listening on ${bindHost}:${env.port} (${env.nodeEnv})`);
    console.log(`[startup] Allowed client origin(s): ${env.clientUrls.join(', ')}`);
    console.log(`[startup] Gemini: ${isAiEnabled() ? `configured (${env.gemini.model})` : 'not configured — rule-based analysis only'}`);
    console.log(
      `[startup] Billing: checkout ${
        isCheckoutConfigured() ? 'connected' : 'not configured'
      }; development upgrade ${isDevUpgradeEnabled() ? 'ENABLED (disabled in production)' : 'disabled'}`,
    );
  });

  const shutdown = async (signal) => {
    console.log(`[shutdown] ${signal} received, closing server…`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
  });
};

start();
