import { Schema, model, Types } from 'mongoose';
import { BIOMASS_SLUGS } from '@biosnap/shared';

const base = { timestamps: true } as const;

const rangeSub = { min: Number, max: Number };

export const wasteScanSchema = new Schema(
  {
    seller: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    images: [String], // private file names, or "sample:<id>" for bundled demo samples
    provider: { type: String, required: true }, // demo | gemini | anthropic | openai
    isDemo: { type: Boolean, default: false },
    analysis: Schema.Types.Mixed, // validated AiAnalysis (see shared/schemas.ts)
    category: { type: String, enum: [...BIOMASS_SLUGS, 'unsupported', 'unclear'], index: true },
    categoryConfirmedBySeller: { type: Boolean, default: false },
    estimate: {
      method: String,
      kg: rangeSub,
      volumeM3: Number,
      inputs: Schema.Types.Mixed,
      assumptions: Schema.Types.Mixed,
      needsMoreInfo: Boolean,
    },
    price: Schema.Types.Mixed, // snapshot of the pricing-engine output at scan time
  },
  base,
);
export const WasteScan = model('WasteScan', wasteScanSchema);
