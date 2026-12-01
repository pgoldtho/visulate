import { createApp } from './app';
import { loadConfig } from './config';
import { createPool } from './db';

export * from './config';
export * from './db';
export * from './errors';
export * from './app';
export * from './types/ai.types';
export * from './ai';
export * from './api/routes/ai.router';
export * from './domains/properties/property.service';
export * from './domains/properties/property.types';
export * from './domains/tenancy/tenancy.service';
export * from './domains/tenancy/tenancy.types';
export * from './domains/contacts/contact.service';
export * from './domains/contacts/contact.types';
export * from './domains/navigation/navigation.service';
export * from './domains/navigation/navigation.types';
export * from './api/routes/navigation.router';
export * from './domains/accounting/accounting.service';
export * from './domains/billing/billing.service';
export * from './domains/payments/payment.service';
export * from './domains/payables/payable.service';
export * from './api/routes/accounting.router';

if (require.main === module) {
  const config = loadConfig();
  const pool = createPool(config);
  const app = createApp({ pool, corsOrigin: config.corsOrigin });

  const port = config.serverPort;
  const host = process.env.HOST || '0.0.0.0';

  const server = app.listen(port, () => {
    console.log(`Visulate Property Management Server listening on http://${host}:${port} (${config.env})`);
  });

  const shutdown = async () => {
    console.log('\nGracefully shutting down Visulate Property Management Server...');
    server.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        console.error('Error closing database pool:', err);
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
