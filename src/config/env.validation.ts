import Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'staging', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3007),
  FRONTEND_URL: Joi.string().uri().default('http://localhost:3000'),

  // Database Validations
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
  DB_SSL: Joi.boolean().default(false),
  DB_SSL_CA_BASE64: Joi.string().allow('').optional(),
  DB_LOGGING: Joi.boolean().default(false),

  // JWT Validations
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('1d'),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // Google OAuth
  GOOGLE_CLIENT_ID: Joi.string().required(),

  // DigitalOcean Spaces
  DO_SPACES_REGION: Joi.string().required(),
  DO_SPACES_ENDPOINT: Joi.string().uri().required(),
  DO_SPACES_BUCKET: Joi.string().required(),
  DO_SPACES_KEY: Joi.string().required(),
  DO_SPACES_SECRET: Joi.string().required(),
  DO_SPACES_CDN_URL: Joi.string().uri().required(),
});