import { z } from 'zod';
import { BIOMASS_SLUGS, MIN_BULK_ORDER_KG, PAYMENT_METHODS, QUALITY_GRADES, ROLES } from './constants';

// ---------------------------------------------------------------- AI vision output
// Whatever AI provider is used (Gemini / Claude / OpenAI / demo), its output must parse into this shape.
// Anything that does not parse is rejected - we never silently invent a result.
export const AiAnalysisSchema = z.object({
  category: z.enum([...BIOMASS_SLUGS, 'unsupported', 'unclear']),
  alternatives: z
    .array(z.object({ category: z.enum(BIOMASS_SLUGS), likelihood: z.enum(['low', 'medium']) }))
    .max(3),
  /** Qualitative on purpose: model self-reported probabilities are not calibrated. */
  confidence: z.enum(['low', 'medium', 'high']),
  condition: z.string().max(300),
  dryness: z.enum(['dry', 'slightly_moist', 'wet', 'unknown']),
  contamination: z.enum(['none', 'low', 'medium', 'high', 'unknown']),
  foreignMaterials: z.array(z.string().max(80)).max(8),
  referenceObjectDetected: z.boolean(),
  pileDimensions: z
    .object({
      lengthM: z.number().positive().max(100),
      widthM: z.number().positive().max(100),
      heightM: z.number().positive().max(30),
      basis: z.string().max(200),
    })
    .nullable(),
  suggestedInfo: z.array(z.string().max(160)).max(6),
  recommendedApplications: z.array(z.string().max(120)).max(5),
  warnings: z.array(z.string().max(240)).max(6),
  needsRetake: z.boolean(),
  retakeReason: z.string().max(240).optional(),
});
export type AiAnalysis = z.infer<typeof AiAnalysisSchema>;

// ---------------------------------------------------------------- quantity estimation input
export const EstimateInputSchema = z
  .object({
    category: z.enum(BIOMASS_SLUGS),
    method: z.enum(['KNOWN_WEIGHT', 'BAGS', 'DIMENSIONS']),
    knownWeightKg: z.number().positive().max(500000).optional(),
    bagCount: z.number().int().positive().max(5000).optional(),
    kgPerBag: z.number().positive().max(100).optional(),
    lengthM: z.number().positive().max(100).optional(),
    widthM: z.number().positive().max(100).optional(),
    heightM: z.number().positive().max(30).optional(),
    shapeFactor: z.number().min(0.2).max(1).optional(),
  })
  .superRefine((v, ctx) => {
    const need = (ok: boolean, path: string, message: string) =>
      ok || ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.method === 'KNOWN_WEIGHT') need(!!v.knownWeightKg, 'knownWeightKg', 'validation.weightRequired');
    if (v.method === 'BAGS') need(!!v.bagCount, 'bagCount', 'validation.bagsRequired');
    if (v.method === 'DIMENSIONS') {
      need(!!v.lengthM, 'lengthM', 'validation.dimensionRequired');
      need(!!v.widthM, 'widthM', 'validation.dimensionRequired');
      need(!!v.heightM, 'heightM', 'validation.dimensionRequired');
    }
  });
export type EstimateInput = z.infer<typeof EstimateInputSchema>;

// ---------------------------------------------------------------- auth
export const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(8).max(20).optional(),
  password: z.string().min(8).max(100),
  role: z.enum(['seller', 'consumer']), // brokers are created by seed/admin only
  language: z.string().max(12).optional(),
  company: z.string().trim().max(120).optional(),
});
export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const AddressSchema = z.object({
  label: z.string().trim().max(80).default('Farm'),
  line1: z.string().trim().max(160).optional(),
  village: z.string().trim().max(80).optional(),
  district: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60).default('Rajasthan'),
  country: z.string().trim().length(2).default('IN'),
  pincode: z.string().trim().max(10).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

// ---------------------------------------------------------------- listings, pickups, payments
export const ListingDraftSchema = z.object({
  scanId: z.string().optional(),
  category: z.enum(BIOMASS_SLUGS),
  estimatedKgMin: z.number().positive(),
  estimatedKgMax: z.number().positive(),
  address: AddressSchema.optional(),
  preferredPickupDate: z.coerce.date().optional(),
  notes: z.string().max(500).optional(),
  contamination: z.enum(['none', 'low', 'medium', 'high', 'unknown']).default('unknown'),
});
export const ListingSubmitSchema = z.object({ requestPickup: z.boolean().default(true) });

export const VerifyWeightSchema = z
  .object({
    grossKg: z.number().positive().max(500000),
    tareKg: z.number().min(0).max(100000),
    grade: z.enum(QUALITY_GRADES),
    moisturePct: z.number().min(0).max(80).optional(),
    deductionsPaise: z.number().int().min(0).default(0),
    notes: z.string().max(500).optional(),
  })
  .refine((v) => v.tareKg < v.grossKg, { message: 'Tare must be lower than gross weight', path: ['tareKg'] });

export const RecordPaymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().max(60).optional(),
});

// ---------------------------------------------------------------- orders & quotations
export const OrderCreateSchema = z.object({
  items: z
    .array(z.object({ productId: z.string(), quantityKg: z.number().positive().max(1_000_000) }))
    .min(1)
    .max(10),
  fulfilment: z.enum(['SELF_PICKUP', 'DELIVERY']),
  company: z.object({ name: z.string().trim().min(2).max(120), gstin: z.string().trim().max(20).optional() }),
  location: AddressSchema,
  preferredDate: z.coerce.date(),
  timeSlot: z.enum(['MORNING', 'AFTERNOON', 'EVENING']),
  vehicleInfo: z.string().trim().max(80).optional(),
  contact: z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().min(8).max(20) }),
  instructions: z.string().max(400).optional(),
});

/** "Place Bulk Order": what the buyer needs. Never depends on current stock. */
export const BulkOrderRequestSchema = z.object({
  category: z.enum(BIOMASS_SLUGS),
  grade: z.enum(QUALITY_GRADES),
  quantityKg: z.number().min(MIN_BULK_ORDER_KG, 'validation.bulkMin').max(5_000_000),
  preferredDate: z.coerce.date(),
  fulfilment: z.enum(['SELF_PICKUP', 'DELIVERY']),
  location: AddressSchema,
  company: z.object({ name: z.string().trim().min(2).max(120), gstin: z.string().trim().max(20).optional() }),
  contact: z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().min(8).max(20) }),
  instructions: z.string().max(400).optional(),
});
export const BulkQuoteSchema = z.object({
  pricePerTonnePaise: z.number().int().positive(),
  validDays: z.number().int().min(1).max(60).default(7),
  note: z.string().max(400).optional(),
  promisedDate: z.coerce.date().optional(),
});
export const BulkAllocateSchema = z.object({
  auto: z.boolean().optional(),
  allocations: z
    .array(z.object({ inventoryItemId: z.string(), kg: z.number().positive() }))
    .max(20)
    .optional(),
});

export const QuotationCreateSchema = z.object({
  type: z.enum(['BULK', 'RECURRING', 'CBG_ENQUIRY', 'REQUIREMENT']),
  productId: z.string().optional(),
  category: z.enum(BIOMASS_SLUGS).optional(),
  productType: z.enum(['RAW_BIOMASS', 'PELLET', 'BRIQUETTE', 'CBG_ENQUIRY']).optional(),
  quantityKg: z.number().positive().max(100_000_000),
  frequency: z.enum(['ONE_TIME', 'WEEKLY', 'MONTHLY', 'QUARTERLY']).default('ONE_TIME'),
  targetPricePerTonnePaise: z.number().int().positive().optional(),
  deliveryLocation: z.string().max(160).optional(),
  notes: z.string().max(500).optional(),
});

export const RoleSchema = z.enum(ROLES);
