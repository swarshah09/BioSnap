import pino from 'pino';
import { env } from './env';

// Structured logs. Sensitive fields are redacted so cookies/passwords never reach log output.
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  redact: ['req.headers.cookie', 'req.headers.authorization', '*.password', '*.passwordHash', '*.apiKey'],
});
