import type { AiAnalysis } from '@biosnap/shared';

// DEMONSTRATION SAMPLES. These are canned, deterministic results for bundled illustrative images.
// They exist so the product can be demonstrated offline without an AI key. They are always labelled
// "demo estimate" in the API response and the UI - the demo provider does NOT look at pixels.

export interface DemoSample {
  id: string;
  title: string;
  analysis: AiAnalysis;
}

const base = {
  alternatives: [],
  foreignMaterials: [] as string[],
  suggestedInfo: [
    'Confirm the pile length, width and height',
    'Place a 1 m rod or a known object beside the pile',
  ],
  warnings: ['Demonstration result: not produced by analysing your photograph.'],
  recommendedApplications: [] as string[],
  needsRetake: false,
  contamination: 'none' as const,
};

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: 'wheat_straw',
    title: 'Wheat straw heap (dry)',
    analysis: {
      ...base,
      category: 'wheat_straw',
      alternatives: [{ category: 'rice_straw', likelihood: 'low' }],
      confidence: 'high',
      condition: 'Golden, intact stalks. Looks clean and free of visible mould.',
      dryness: 'dry',
      referenceObjectDetected: true,
      pileDimensions: {
        lengthM: 4,
        widthM: 3,
        heightM: 1.3,
        basis: 'Demo: 1 m reference rod beside the pile',
      },
      recommendedApplications: ['Feedstock for biomass-pellet manufacturers', 'Feedstock for biogas plants'],
    },
  },
  {
    id: 'rice_straw',
    title: 'Rice straw (slightly moist)',
    analysis: {
      ...base,
      category: 'rice_straw',
      alternatives: [{ category: 'wheat_straw', likelihood: 'low' }],
      confidence: 'medium',
      condition: 'Long pale stalks, some darker patches near the base.',
      dryness: 'slightly_moist',
      contamination: 'low',
      foreignMaterials: ['Some soil clods'],
      referenceObjectDetected: false,
      pileDimensions: null,
      suggestedInfo: ['Enter pile length, width and height', 'Or enter the number of bags / known weight'],
      recommendedApplications: [
        'Feedstock for biogas plants (after drying)',
        'Feedstock for biomass-pellet manufacturers',
      ],
      warnings: [
        'Demonstration result: not produced by analysing your photograph.',
        'Rice straw has high silica; ash handling matters.',
      ],
    },
  },
  {
    id: 'mustard_stalks',
    title: 'Mustard stalks (dry)',
    analysis: {
      ...base,
      category: 'mustard_stalks',
      alternatives: [{ category: 'cotton_stalks', likelihood: 'low' }],
      confidence: 'medium',
      condition: 'Woody brown stalks, dry, stacked in a loose heap.',
      dryness: 'dry',
      referenceObjectDetected: true,
      pileDimensions: {
        lengthM: 3.5,
        widthM: 2.5,
        heightM: 1.4,
        basis: 'Demo: 1 m reference rod beside the pile',
      },
      recommendedApplications: ['Feedstock for biomass-pellet manufacturers'],
    },
  },
  {
    id: 'cotton_stalks',
    title: 'Cotton stalks',
    analysis: {
      ...base,
      category: 'cotton_stalks',
      alternatives: [{ category: 'mustard_stalks', likelihood: 'low' }],
      confidence: 'medium',
      condition: 'Woody stalks with some leaf residue.',
      dryness: 'dry',
      contamination: 'low',
      foreignMaterials: ['Leaf litter'],
      referenceObjectDetected: false,
      pileDimensions: null,
      recommendedApplications: ['Feedstock for biomass-pellet manufacturers'],
    },
  },
  {
    id: 'rice_husk',
    title: 'Rice husk (bagged)',
    analysis: {
      ...base,
      category: 'rice_husk',
      alternatives: [],
      confidence: 'high',
      condition: 'Light, loose husk in sacks. Dry.',
      dryness: 'dry',
      referenceObjectDetected: false,
      pileDimensions: null,
      suggestedInfo: ['Count the bags and enter the weight of one bag if known'],
      recommendedApplications: ['Feedstock for biomass-pellet manufacturers'],
    },
  },
  {
    id: 'sawdust',
    title: 'Sawdust',
    analysis: {
      ...base,
      category: 'sawdust',
      alternatives: [],
      confidence: 'high',
      condition: 'Fine, light-brown dust, dry.',
      dryness: 'dry',
      referenceObjectDetected: false,
      pileDimensions: null,
      recommendedApplications: ['Feedstock for biomass-pellet manufacturers'],
    },
  },
  {
    id: 'unclear',
    title: 'Blurry photo (retake example)',
    analysis: {
      ...base,
      category: 'unclear',
      confidence: 'low',
      condition: 'The photograph is too dark and blurry to identify the material.',
      dryness: 'unknown',
      contamination: 'unknown',
      referenceObjectDetected: false,
      pileDimensions: null,
      needsRetake: true,
      retakeReason: 'The image is blurry. Hold the phone steady, use daylight and capture the whole pile.',
      suggestedInfo: ['Retake the photo', 'Or choose the material yourself'],
    },
  },
  {
    id: 'unsupported',
    title: 'Unsupported material example',
    analysis: {
      ...base,
      category: 'unsupported',
      confidence: 'medium',
      condition: 'This looks like mixed household or plastic waste, not agricultural biomass.',
      dryness: 'unknown',
      contamination: 'high',
      foreignMaterials: ['Plastic', 'Mixed waste'],
      referenceObjectDetected: false,
      pileDimensions: null,
      needsRetake: true,
      retakeReason:
        'BioSnap only buys agricultural residue. Choose the material yourself if this is a mistake.',
      suggestedInfo: [],
    },
  },
];

export const DEMO_SAMPLE_MAP = Object.fromEntries(DEMO_SAMPLES.map((s) => [s.id, s]));
