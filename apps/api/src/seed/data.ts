// Static, FICTIONAL demonstration data. Names, companies, phone numbers and prices are invented
// and illustrative; none of it represents real BioSnap customers, suppliers, facilities or market rates.
import type { BiomassSlug } from '@biosnap/shared';

export const CATEGORIES: {
  slug: BiomassSlug;
  name: string;
  density: [number, number];
  bag: [number, number];
  apps: string[];
  shape?: number;
}[] = [
  {
    slug: 'wheat_straw',
    name: 'Wheat straw',
    density: [58, 70],
    bag: [15, 25],
    apps: ['Feedstock for biomass-pellet manufacturers', 'Feedstock for biogas plants'],
  },
  {
    slug: 'rice_straw',
    name: 'Rice straw',
    density: [45, 65],
    bag: [12, 20],
    apps: ['Feedstock for biogas plants (after drying)', 'Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'mustard_stalks',
    name: 'Mustard stalks',
    density: [90, 130],
    bag: [20, 30],
    apps: ['Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'cotton_stalks',
    name: 'Cotton stalks',
    density: [110, 150],
    bag: [20, 30],
    apps: ['Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'sugarcane_bagasse',
    name: 'Sugarcane bagasse',
    density: [80, 120],
    bag: [15, 25],
    apps: ['Feedstock for biogas plants', 'Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'maize_residue',
    name: 'Maize residue',
    density: [70, 100],
    bag: [15, 25],
    apps: ['Feedstock for biomass-pellet manufacturers', 'Feedstock for biogas plants'],
  },
  {
    slug: 'groundnut_shells',
    name: 'Groundnut shells',
    density: [100, 140],
    bag: [20, 30],
    apps: ['Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'rice_husk',
    name: 'Rice husk',
    density: [90, 120],
    bag: [25, 35],
    apps: ['Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'sawdust',
    name: 'Sawdust',
    density: [150, 220],
    bag: [28, 40],
    apps: ['Feedstock for biomass-pellet manufacturers'],
  },
  {
    slug: 'mixed_biomass',
    name: 'Mixed agricultural biomass',
    density: [70, 110],
    bag: [15, 28],
    apps: ['Feedstock for biogas plants'],
  },
];

/** Illustrative state-wide procurement rates, paise/kg. Not live market rates. */
export const BASE_PRICES: Record<BiomassSlug, number> = {
  wheat_straw: 400,
  rice_straw: 350,
  mustard_stalks: 500,
  cotton_stalks: 550,
  sugarcane_bagasse: 300,
  maize_residue: 380,
  groundnut_shells: 650,
  rice_husk: 500,
  sawdust: 700,
  mixed_biomass: 330,
};

export const DISTRICTS = [
  'Banswara',
  'Udaipur',
  'Jodhpur',
  'Kota',
  'Jaipur',
  'Chittorgarh',
  'Bhilwara',
  'Ajmer',
] as const;
export const HUB_FOR_DISTRICT: Record<string, 'Banswara' | 'Kota' | 'Jodhpur'> = {
  Banswara: 'Banswara',
  Udaipur: 'Banswara',
  Chittorgarh: 'Banswara',
  Kota: 'Kota',
  Bhilwara: 'Kota',
  Ajmer: 'Kota',
  Jodhpur: 'Jodhpur',
  Jaipur: 'Jodhpur',
};

export const FARMER_NAMES = [
  'Ramlal Meena',
  'Sita Devi Bhil',
  'Kanhaiya Lal Patel',
  'Mohan Singh Rathore',
  'Geeta Kumari',
  'Bhanwar Lal Jat',
  'Pushpa Devi',
  'Devilal Gurjar',
  'Hari Om Sharma',
  'Laxmi Bai Meghwal',
  'Suresh Choudhary',
  'Kamla Devi',
  'Prakash Dangi',
  'Rukmani Bai',
  'Narayan Lal Gayri',
  'Savitri Devi',
  'Gopal Singh Chundawat',
  'Mangi Lal Kalbelia',
  'Shanti Devi',
  'Udai Singh Ranawat',
  'Badri Lal Sharma',
  'Chanda Kumari',
  'Roop Singh Shekhawat',
  'Meera Bai Parmar',
  'Jagdish Prasad Verma',
];
export const BUYERS = [
  { company: 'Aravali Steel Works (Demo)', industry: 'Steel re-rolling', district: 'Jaipur' },
  { company: 'Hadoti Paper Mills (Demo)', industry: 'Paper & packaging', district: 'Kota' },
  { company: 'Marwar Textile Dyeing (Demo)', industry: 'Textile boilers', district: 'Jodhpur' },
  { company: 'Mewar Ceramic Industries (Demo)', industry: 'Ceramics', district: 'Udaipur' },
  { company: 'Vagad Food Processing (Demo)', industry: 'Food processing', district: 'Banswara' },
  { company: 'Chambal Fertilizer Co-op (Demo)', industry: 'Fertiliser', district: 'Kota' },
  { company: 'Ajmer Brick Kilns Assoc. (Demo)', industry: 'Brick kilns', district: 'Ajmer' },
  { company: 'Bhilwara Spinning Mills (Demo)', industry: 'Spinning mills', district: 'Bhilwara' },
];
export const DRIVERS = [
  'Dinesh Kumar',
  'Ramesh Choudhary',
  'Mukesh Gurjar',
  'Arjun Singh',
  'Lakhan Meena',
  'Bablu Khan',
];

export const HUBS = [
  {
    key: 'Banswara',
    name: 'Banswara Storage Hub (Demo)',
    kind: 'HUB',
    district: 'Banswara',
    capabilities: ['PELLET', 'BRIQUETTE'],
    capacityKgPerDay: 20000,
  },
  {
    key: 'Kota',
    name: 'Kota Aggregation Hub (Demo)',
    kind: 'HUB',
    district: 'Kota',
    capabilities: ['PELLET', 'BRIQUETTE'],
    capacityKgPerDay: 30000,
  },
  {
    key: 'Jodhpur',
    name: 'Jodhpur Agri-Waste Hub (Demo)',
    kind: 'HUB',
    district: 'Jodhpur',
    capabilities: ['PELLET', 'BRIQUETTE'],
    capacityKgPerDay: 25000,
  },
  {
    key: 'Udaipur',
    name: 'Udaipur Collection Centre (Demo)',
    kind: 'COLLECTION_CENTRE',
    district: 'Udaipur',
    capabilities: [],
    capacityKgPerDay: 8000,
  },
  {
    key: 'Bhilwara',
    name: 'Bhilwara Collection Centre (Demo)',
    kind: 'COLLECTION_CENTRE',
    district: 'Bhilwara',
    capabilities: [],
    capacityKgPerDay: 8000,
  },
] as const;
