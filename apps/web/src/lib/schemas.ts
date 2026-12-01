import { z } from 'zod';

// Form schemas. Messages are i18n KEYS (validation.*), translated when shown - no hard-coded English in components.
export const loginSchema = z.object({
  email: z.string().trim().min(1, 'validation.required').email('validation.email'),
  password: z.string().min(1, 'validation.required'),
});
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'validation.name'),
  email: z.string().trim().min(1, 'validation.required').email('validation.email'),
  phone: z
    .string()
    .trim()
    .min(8, 'validation.phone')
    .max(20, 'validation.phone')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8, 'validation.password'),
  company: z.string().trim().optional(),
});
export const num = (key = 'validation.number') => z.coerce.number({ invalid_type_error: key }).positive(key);
