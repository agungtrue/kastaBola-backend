import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import { join } from 'path';

// Load env spesifik jika ada (.env.production / .env.staging), fallback ke .env
const nodeEnv = process.env.NODE_ENV || 'development';
const envPath = join(process.cwd(), `.env.${nodeEnv}`);
dotenv.config({ path: fs.existsSync(envPath) ? envPath : '.env' });

const isProd = nodeEnv === 'production';
const useSsl = process.env.DB_SSL === 'true';

function resolveSslConfig() {
  if (!useSsl) return false;

  if (process.env.DB_SSL_CA_BASE64) {
    return {
      rejectUnauthorized: true,
      ca: Buffer.from(process.env.DB_SSL_CA_BASE64, 'base64').toString('utf-8'),
    };
  }

  // Prioritas 2: File fisik ca-certificate.crt di root project / container
  const certPath = join(process.cwd(), 'ca-certificate.crt');
  if (fs.existsSync(certPath)) {
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(certPath, 'utf-8'),
    };
  }

  return { rejectUnauthorized: false };
}

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: resolveSslConfig(),
  entities: [
    isProd ? 'dist/**/*.entity.js' : 'src/**/*.entity.ts',
  ],
  migrations: [
    isProd ? 'dist/database/migrations/*.js' : 'src/database/migrations/*.ts',
  ],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
  extra: {
    max: isProd ? 20 : 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  },
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;