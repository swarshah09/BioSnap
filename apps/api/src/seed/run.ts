import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import * as M from '../models';
import { DEMO_SAMPLES } from '../ai/samples';
import { runScan, applyEstimate } from '../services/scanService';
import { setMarketPrice } from '../services/pricing';
import {
  createDraft,
  submit,
  brokerReview,
  approve,
  reject,
  cancel,
  requestPickupFor,
} from '../services/listingService';
import {
  assignVehicle,
  dispatchPickup,
  markCollected,
  verifyWeight,
  deliverToHub,
} from '../services/pickupService';
import { recordFarmerPayment } from '../services/paymentService';
import { advanceBatch, createBatch } from '../services/processingService';
import { availableKg, ensureItem } from '../services/inventoryService';
import { advanceOrder, placeOrder } from '../services/orderService';
import * as BO from '../services/bulkOrderService';
import { createQuotation, brokerQuote } from '../services/quotationService';
import { clearConfigCache, getConfig } from '../services/platformConfig';
import { DISTRICT_COORDS } from '../utils/geo';
import { features } from '../config/features';
import {
  BASE_PRICES,
  BUYERS,
  CATEGORIES,
  DISTRICTS,
  DRIVERS,
  FARMER_NAMES,
  HUBS,
  HUB_FOR_DISTRICT,
} from './data';

// ---------------------------------------------------------------------------------------------
// Deterministic demo seed. Business records are created through the SAME services the app uses
// (so inventory, payouts and finance are internally consistent), then timestamps are back-dated
// so monthly charts have history. All identities are fictional.
// ---------------------------------------------------------------------------------------------

const DAY = 86400_000;
let seedState = 20260101;
const rnd = () => (seedState = (seedState * 1664525 + 1013904223) % 4294967296) / 4294967296; // fixed-seed LCG
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

function guardReset() {
  const name = mongoose.connection.name;
  const safeName = /(dev|demo|test)/i.test(name);
  if (env.NODE_ENV === 'production') throw new Error('Refusing to reset: NODE_ENV=production');
  if (!safeName && env.ALLOW_DEMO_RESET !== 'true')
    throw new Error(
      `Refusing to reset database "${name}": its name must contain dev, demo or test (or set ALLOW_DEMO_RESET=true outside production).`,
    );
}

async function backdate(
  model: mongoose.Model<any>,
  id: unknown,
  base: Date,
  extra: Record<string, unknown> = {},
  history = true,
) {
  const doc: any = await model.findById(id).lean();
  const set: Record<string, unknown> = {
    createdAt: base,
    updatedAt: new Date(base.getTime() + 6 * 3600_000),
    ...extra,
  };
  if (history && doc?.history)
    doc.history.forEach(
      (h: any, i: number) => (set[`history.${i}.at`] = new Date(base.getTime() + i * 4 * 3600_000)),
    );
  await model.collection.updateOne({ _id: doc._id }, { $set: set });
}

export async function seed() {
  const cfg = await getConfig();
  const passwordHash = await bcrypt.hash('Demo@1234', 8);

  // --- catalogue
  await M.BiomassCategory.insertMany(
    CATEGORIES.map((c) => ({
      slug: c.slug,
      name: c.name,
      densityKgM3: { min: c.density[0], max: c.density[1] },
      kgPerBag: { min: c.bag[0], max: c.bag[1] },
      defaultShapeFactor: 0.5,
      applications: c.apps,
      imageUrl: `/samples/${c.slug}.png`,
    })),
  );

  // --- prices: an older superseded version (history) + the current active version
  for (const c of CATEGORIES) {
    const old = await setMarketPrice({
      category: c.slug,
      state: 'Rajasthan',
      procurementPaisePerKg: Math.round(BASE_PRICES[c.slug] * 0.92),
      sellingPaisePerKg: Math.round(BASE_PRICES[c.slug] * 1.3),
      effectiveFrom: daysAgo(120),
      note: 'Previous season rate (illustrative)',
    });
    await M.MarketPrice.updateOne({ _id: old._id }, { createdAt: daysAgo(120) });
    await setMarketPrice({
      category: c.slug,
      state: 'Rajasthan',
      procurementPaisePerKg: BASE_PRICES[c.slug],
      sellingPaisePerKg: Math.round(BASE_PRICES[c.slug] * 1.35),
      seasonalAdjustmentPct: c.slug === 'rice_straw' ? 5 : 0,
      effectiveFrom: daysAgo(100),
      note: 'Illustrative demonstration rate, not a live market price',
    });
  }
  await setMarketPrice({
    category: 'mustard_stalks',
    state: 'Rajasthan',
    district: 'Banswara',
    procurementPaisePerKg: 520,
    effectiveFrom: daysAgo(60),
    note: 'District rate (illustrative)',
  });
  await setMarketPrice({
    category: 'rice_husk',
    state: 'Rajasthan',
    district: 'Kota',
    procurementPaisePerKg: 520,
    effectiveFrom: daysAgo(60),
    note: 'District rate (illustrative)',
  });

  // --- users
  const admin = await M.User.create({
    name: 'BioSnap Admin (Demo)',
    email: 'admin@demo.biosnap.test',
    role: 'broker',
    passwordHash,
    language: 'en',
    isDemo: true,
    phone: '+91 90000 00000',
  });
  const langs = ['hi', 'hi', 'gu', 'mr', 'hi', 'en'];
  const farmers: any[] = [];
  for (let i = 0; i < 25; i++) {
    const district = i === 0 ? 'Banswara' : DISTRICTS[i % DISTRICTS.length];
    const u = await M.User.create({
      name: FARMER_NAMES[i],
      email:
        i === 0 ? 'farmer@demo.biosnap.test' : `farmer${String(i + 1).padStart(2, '0')}@demo.biosnap.test`,
      role: 'seller',
      passwordHash,
      language: i === 0 ? 'hi' : langs[i % langs.length],
      phone: `+91 90000 ${String(10000 + i).slice(1)}`,
      isDemo: true,
    });
    await M.SellerProfile.create({
      user: u._id,
      district,
      state: 'Rajasthan',
      village: `${district} village ${i + 1} (demo)`,
      landAcres: 2 + (i % 9),
      verification: i % 7 === 6 ? 'PENDING' : 'VERIFIED',
      preferredPayment: (['UPI', 'UPI', 'BANK_TRANSFER', 'CASH'] as const)[i % 4],
      upiHandleMasked: `${u.name.slice(0, 2).toLowerCase()}****@upi`,
    });
    farmers.push({ user: u, district });
  }
  const buyers: any[] = [];
  for (let i = 0; i < BUYERS.length; i++) {
    const b = BUYERS[i];
    const u = await M.User.create({
      name: `${b.company.split(' ')[0]} Procurement`,
      email: i === 0 ? 'buyer@demo.biosnap.test' : `buyer${i + 1}@demo.biosnap.test`,
      role: 'consumer',
      passwordHash,
      language: 'en',
      isDemo: true,
      phone: `+91 90001 ${String(10000 + i).slice(1)}`,
    });
    await M.ConsumerProfile.create({
      user: u._id,
      companyName: b.company,
      industry: b.industry,
      district: b.district,
      state: 'Rajasthan',
      gstinDemo: `DEMO-GSTIN-${1000 + i}`,
    });
    buyers.push({ user: u, ...b });
  }

  // --- hubs & vehicles
  const hubs: Record<string, any> = {};
  for (const h of HUBS) {
    const c = DISTRICT_COORDS[h.district];
    hubs[h.key] = await M.ProcessingHub.create({
      name: h.name,
      kind: h.kind,
      district: h.district,
      lat: c[0],
      lng: c[1],
      capabilities: h.capabilities,
      capacityKgPerDay: h.capacityKgPerDay,
    });
  }
  const vehicles: any[] = [];
  const vTypes = [
    ['Mini truck', 1500],
    ['Tractor-trolley', 3000],
    ['Pickup 4x4', 1000],
    ['Mini truck', 1500],
    ['Truck (6-tyre)', 6000],
    ['Tractor-trolley', 3000],
  ] as const;
  for (let i = 0; i < 6; i++)
    vehicles.push(
      await M.Vehicle.create({
        regNo: `RJ 00 DEMO ${String(101 + i)}`,
        type: vTypes[i][0],
        capacityKg: vTypes[i][1],
        driver: { name: DRIVERS[i], phone: `+91 90002 ${String(10000 + i).slice(1)}` },
        baseDistrict: DISTRICTS[i],
      }),
    );

  // --- listings through the real workflow ------------------------------------------------------
  type Stage =
    | 'DRAFT'
    | 'SUBMITTED'
    | 'REQUESTED'
    | 'UNDER_REVIEW'
    | 'APPROVED'
    | 'CONFIRMED'
    | 'ASSIGNED'
    | 'ON_THE_WAY'
    | 'COLLECTED'
    | 'VERIFIED'
    | 'SETTLED'
    | 'REJECTED'
    | 'CANCELLED';
  interface Spec {
    farmer: number;
    cat: string;
    kg: number;
    stage: Stage;
    ago: number;
    hub?: string;
    sample?: string;
    actualFactor?: number;
  }
  const specs: Spec[] = [
    // verified/settled ones with designed hubs (hub raw stock is derived from these)
    {
      farmer: 0,
      cat: 'wheat_straw',
      kg: 1800,
      stage: 'SETTLED',
      ago: 150,
      hub: 'Banswara',
      sample: 'wheat_straw',
      actualFactor: 1.03,
    },
    {
      farmer: 8,
      cat: 'wheat_straw',
      kg: 2200,
      stage: 'SETTLED',
      ago: 132,
      hub: 'Banswara',
      sample: 'wheat_straw',
      actualFactor: 0.86,
    },
    {
      farmer: 16,
      cat: 'mustard_stalks',
      kg: 1500,
      stage: 'SETTLED',
      ago: 114,
      hub: 'Banswara',
      sample: 'mustard_stalks',
      actualFactor: 1.08,
    },
    {
      farmer: 3,
      cat: 'rice_straw',
      kg: 2000,
      stage: 'SETTLED',
      ago: 96,
      hub: 'Kota',
      sample: 'rice_straw',
      actualFactor: 0.76,
    },
    {
      farmer: 11,
      cat: 'rice_straw',
      kg: 1600,
      stage: 'SETTLED',
      ago: 80,
      hub: 'Kota',
      sample: 'rice_straw',
      actualFactor: 1.02,
    },
    {
      farmer: 19,
      cat: 'rice_husk',
      kg: 2400,
      stage: 'SETTLED',
      ago: 64,
      hub: 'Kota',
      sample: 'rice_husk',
      actualFactor: 0.97,
    },
    {
      farmer: 2,
      cat: 'cotton_stalks',
      kg: 1700,
      stage: 'SETTLED',
      ago: 48,
      hub: 'Jodhpur',
      sample: 'cotton_stalks',
      actualFactor: 1.16,
    },
    {
      farmer: 10,
      cat: 'mustard_stalks',
      kg: 1900,
      stage: 'SETTLED',
      ago: 34,
      hub: 'Jodhpur',
      sample: 'mustard_stalks',
      actualFactor: 0.93,
    },
    {
      farmer: 12,
      cat: 'wheat_straw',
      kg: 1300,
      stage: 'VERIFIED',
      ago: 12,
      hub: 'Jodhpur',
      sample: 'wheat_straw',
      actualFactor: 1.0,
    },
    {
      farmer: 18,
      cat: 'sawdust',
      kg: 900,
      stage: 'VERIFIED',
      ago: 9,
      hub: 'Jodhpur',
      sample: 'sawdust',
      actualFactor: 0.98,
    },
    // in-flight pickups
    { farmer: 4, cat: 'wheat_straw', kg: 700, stage: 'COLLECTED', ago: 5, sample: 'wheat_straw' },
    { farmer: 5, cat: 'rice_straw', kg: 900, stage: 'ON_THE_WAY', ago: 3, sample: 'rice_straw' },
    { farmer: 9, cat: 'cotton_stalks', kg: 800, stage: 'ASSIGNED', ago: 3, sample: 'cotton_stalks' },
    { farmer: 0, cat: 'wheat_straw', kg: 500, stage: 'CONFIRMED', ago: 2, sample: 'wheat_straw' },
    { farmer: 6, cat: 'mustard_stalks', kg: 650, stage: 'REQUESTED', ago: 1, sample: 'mustard_stalks' },
    // listings without pickups
    { farmer: 0, cat: 'wheat_straw', kg: 400, stage: 'DRAFT', ago: 1, sample: 'wheat_straw' },
    { farmer: 7, cat: 'rice_straw', kg: 500, stage: 'DRAFT', ago: 2 },
    { farmer: 13, cat: 'sawdust', kg: 300, stage: 'DRAFT', ago: 1 },
    { farmer: 14, cat: 'rice_husk', kg: 450, stage: 'DRAFT', ago: 3 },
    { farmer: 15, cat: 'wheat_straw', kg: 600, stage: 'SUBMITTED', ago: 1 },
    { farmer: 17, cat: 'mustard_stalks', kg: 550, stage: 'SUBMITTED', ago: 1 },
    { farmer: 20, cat: 'cotton_stalks', kg: 750, stage: 'SUBMITTED', ago: 2 },
    { farmer: 21, cat: 'rice_straw', kg: 1000, stage: 'SUBMITTED', ago: 2 },
    { farmer: 22, cat: 'wheat_straw', kg: 850, stage: 'UNDER_REVIEW', ago: 3 },
    { farmer: 23, cat: 'maize_residue', kg: 600, stage: 'UNDER_REVIEW', ago: 4 },
    { farmer: 24, cat: 'groundnut_shells', kg: 350, stage: 'UNDER_REVIEW', ago: 4 },
    { farmer: 1, cat: 'wheat_straw', kg: 950, stage: 'APPROVED', ago: 4 },
    { farmer: 14, cat: 'mustard_stalks', kg: 700, stage: 'APPROVED', ago: 5 },
    { farmer: 21, cat: 'sugarcane_bagasse', kg: 1200, stage: 'REJECTED', ago: 20 },
    { farmer: 22, cat: 'mixed_biomass', kg: 400, stage: 'CANCELLED', ago: 15 },
  ];

  const listings: any[] = [];
  let vIdx = 0;
  for (const s of specs) {
    const f = farmers[s.farmer];
    const cat = CATEGORIES.find((c) => c.slug === s.cat)!;
    // Pick pile dimensions that yield roughly the designed weight (so AI-estimate vs verified differ realistically).
    const meanDensity = (cat.density[0] + cat.density[1]) / 2;
    const vol = s.kg / meanDensity;
    const [W, H, shape] = [3, 1.5, 0.5];
    const L = Math.round((vol / (W * H * shape)) * 10) / 10;
    const sample = s.sample ?? 'wheat_straw';
    const scan: any = await runScan({
      seller: f.user._id,
      files: [],
      sampleId: sample,
      mode: 'demo',
      state: 'Rajasthan',
      district: f.district,
    });
    await M.WasteScan.updateOne({ _id: scan._id }, { category: s.cat, 'analysis.category': s.cat });
    await applyEstimate(
      scan._id,
      { category: s.cat as any, method: 'DIMENSIONS', lengthM: L, widthM: W, heightM: H, shapeFactor: shape },
      'Rajasthan',
      f.district,
      'low',
    );
    const est: any = (await M.WasteScan.findById(scan._id).lean())!.estimate;
    const lat = DISTRICT_COORDS[f.district];
    const listing: any = await createDraft(f.user._id, {
      scanId: String(scan._id),
      category: s.cat,
      estimatedKgMin: est.kg.min,
      estimatedKgMax: est.kg.max,
      contamination: 'low',
      address: {
        label: 'Farm',
        village: `${f.district} village (demo)`,
        district: f.district,
        state: 'Rajasthan',
        country: 'IN',
        lat: lat[0] + (rnd() - 0.5) * 0.25,
        lng: lat[1] + (rnd() - 0.5) * 0.25,
      },
      preferredPickupDate: daysAgo(s.ago - 3),
    });
    listings.push({ listing, s, f, vehicleOk: false });
    if (s.stage === 'DRAFT') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      continue;
    }

    const wantsPickup = !['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(s.stage);
    await submit(listing, wantsPickup);
    if (s.stage === 'SUBMITTED' || s.stage === 'REQUESTED') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      if (listing.pickup) await backdate(M.PickupRequest, listing.pickup, daysAgo(s.ago));
      continue;
    }
    if (s.stage === 'REJECTED') {
      await reject(listing, admin as any, 'Residue type is not accepted in this area (demo)');
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      continue;
    }
    if (s.stage === 'CANCELLED') {
      await cancel(listing, f.user as any);
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      continue;
    }
    await brokerReview(listing, admin as any);
    if (s.stage === 'UNDER_REVIEW') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      continue;
    }
    await approve(listing, admin as any);
    if (s.stage === 'APPROVED') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      continue;
    }
    const pickup: any = await M.PickupRequest.findById(listing.pickup);
    if (s.stage === 'CONFIRMED') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      await backdate(M.PickupRequest, pickup._id, daysAgo(s.ago));
      continue;
    }

    const v = vehicles[vIdx++ % vehicles.length];
    // Completed trips free their vehicle; only in-flight ones keep a truck assigned.
    await M.Vehicle.updateOne({ _id: v._id }, { status: 'AVAILABLE' });
    const km = 25 + Math.round(rnd() * 70);
    await assignVehicle(
      pickup,
      { vehicleId: String(v._id), scheduledDate: daysAgo(s.ago - 3), estimatedDistanceKm: km },
      admin as any,
    );
    if (s.stage === 'ASSIGNED') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      await backdate(M.PickupRequest, pickup._id, daysAgo(s.ago), { scheduledDate: daysAgo(s.ago - 3) });
      continue;
    }
    await dispatchPickup(pickup, admin as any);
    if (s.stage === 'ON_THE_WAY') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      await backdate(M.PickupRequest, pickup._id, daysAgo(s.ago), { scheduledDate: daysAgo(s.ago - 3) });
      continue;
    }
    await markCollected(pickup, admin as any);
    if (s.stage === 'COLLECTED') {
      await backdate(M.WasteListing, listing._id, daysAgo(s.ago));
      await backdate(M.PickupRequest, pickup._id, daysAgo(s.ago), { scheduledDate: daysAgo(s.ago - 3) });
      continue;
    }

    const mid = (est.kg.min + est.kg.max) / 2;
    const net = Math.round(mid * (s.actualFactor ?? 1));
    const tare = Math.round(net * 0.08 + 40);
    const grade = (['A', 'A', 'B', 'A', 'B', 'C'] as const)[specs.indexOf(s) % 6];
    const moisture = s.cat === 'rice_straw' ? 18 : 12 + Math.round(rnd() * 3);
    await verifyWeight(
      pickup,
      {
        grossKg: net + tare,
        tareKg: tare,
        grade,
        moisturePct: moisture,
        deductionsPaise: 0,
        notes: 'On-site weighbridge (demo data)',
      },
      admin as any,
    );
    const reloaded: any = await M.WasteListing.findById(listing._id);
    if (s.stage === 'SETTLED')
      await recordFarmerPayment(
        listing._id,
        { method: (['UPI', 'UPI', 'BANK_TRANSFER', 'CASH'] as const)[specs.indexOf(s) % 4] },
        admin as any,
      );
    if (s.hub)
      await deliverToHub(
        (await M.PickupRequest.findById(pickup._id))!,
        String(hubs[s.hub]._id),
        admin as any,
      );

    const base = daysAgo(s.ago);
    const t = (d: number) => new Date(base.getTime() + d * DAY);
    await backdate(M.WasteListing, listing._id, base, {
      'verification.verifiedAt': t(4),
      'hubDelivery.at': t(5),
    });
    await backdate(M.PickupRequest, pickup._id, base, { scheduledDate: t(3), requestedDate: t(3) });
    if (reloaded.payment || s.stage === 'SETTLED') {
      const pay = await M.Payment.findOne({ listing: listing._id });
      if (pay)
        await M.Payment.collection.updateOne(
          { _id: pay._id },
          { $set: { createdAt: t(5), updatedAt: t(5), paidAt: t(5) } },
        );
    }
  }

  // Revised business model: BioSnap sells segregated RAW waste. The processed-fuel demo (batches, pellets, briquettes,
  // CBG) is only seeded when FEATURE_MANUFACTURING / FEATURE_PROCESSED_FUEL_SALES are switched on.
  const processedDemo = features().manufacturing || features().processedFuelSales;

  // --- processing batches (consume the delivered raw stock, produce finished inventory)
  interface BSpec {
    hub: string;
    cat: string;
    out: 'PELLET' | 'BRIQUETTE';
    kg: number;
    stage: 'COMPLETED' | 'DRYING' | 'CANCELLED';
    ago: number;
  }
  const batches: BSpec[] = !processedDemo
    ? []
    : [
        { hub: 'Banswara', cat: 'wheat_straw', out: 'PELLET', kg: 1500, stage: 'COMPLETED', ago: 135 },
        { hub: 'Banswara', cat: 'wheat_straw', out: 'PELLET', kg: 1500, stage: 'COMPLETED', ago: 105 },
        { hub: 'Banswara', cat: 'mustard_stalks', out: 'BRIQUETTE', kg: 1000, stage: 'COMPLETED', ago: 98 },
        { hub: 'Kota', cat: 'rice_straw', out: 'PELLET', kg: 1500, stage: 'COMPLETED', ago: 78 },
        { hub: 'Kota', cat: 'rice_husk', out: 'PELLET', kg: 2000, stage: 'COMPLETED', ago: 52 },
        { hub: 'Kota', cat: 'rice_straw', out: 'BRIQUETTE', kg: 1200, stage: 'COMPLETED', ago: 46 },
        { hub: 'Jodhpur', cat: 'cotton_stalks', out: 'BRIQUETTE', kg: 1200, stage: 'COMPLETED', ago: 30 },
        { hub: 'Jodhpur', cat: 'mustard_stalks', out: 'PELLET', kg: 1300, stage: 'COMPLETED', ago: 20 },
        { hub: 'Jodhpur', cat: 'wheat_straw', out: 'PELLET', kg: 800, stage: 'DRYING', ago: 4 },
        { hub: 'Jodhpur', cat: 'mustard_stalks', out: 'PELLET', kg: 300, stage: 'CANCELLED', ago: 8 },
      ];
  const stagesUpTo = ['SORTING', 'DRYING', 'SIZE_REDUCTION', 'PROCESSING', 'QUALITY_CHECK'] as const;
  for (const b of batches) {
    const batch: any = await createBatch(
      { hubId: String(hubs[b.hub]._id), category: b.cat, outputType: b.out, inputKg: b.kg },
      admin as any,
    );
    if (b.stage === 'CANCELLED') {
      await advanceBatch(batch, 'CANCELLED', admin as any);
      await backdate(M.ProcessingBatch, batch._id, daysAgo(b.ago));
      continue;
    }
    const upTo = b.stage === 'DRYING' ? 2 : stagesUpTo.length;
    for (let i = 0; i < upTo; i++) await advanceBatch(batch, stagesUpTo[i], admin as any);
    if (b.stage === 'DRYING') {
      await backdate(M.ProcessingBatch, batch._id, daysAgo(b.ago));
      continue;
    }
    const y = cfg.conversionYields[b.out];
    await advanceBatch(batch, 'COMPLETED', admin as any, {
      actualOutputKg: Math.round(b.kg * y * (0.97 + rnd() * 0.05)),
      otherCostPaise: Math.round(b.kg * 12),
    });
    await backdate(M.ProcessingBatch, batch._id, daysAgo(b.ago), { completedAt: daysAgo(b.ago - 3) });
  }

  // --- marketplace products (stock comes from hub inventory)
  const mk = async (
    hubKey: string,
    productType: string,
    category: string,
    name: string,
    price: number,
    moq: number,
    grade: string,
    specs: any,
    desc: string,
  ) => {
    if (productType !== 'RAW_BIOMASS' && !processedDemo) return null; // processed fuels are switched off
    const hub = hubs[hubKey];
    const inv =
      productType === 'CBG_ENQUIRY'
        ? undefined
        : await ensureItem({ hub: hub._id, productType, category, grade });
    return M.Product.create({
      name,
      productType,
      category,
      description: desc,
      imageUrl: `/products/${productType === 'PELLET' ? 'pellet' : productType === 'BRIQUETTE' ? 'briquette' : productType === 'CBG_ENQUIRY' ? 'cbg' : 'raw'}.png`,
      pricePerTonnePaise: price * 100,
      minOrderKg: moq,
      hub: hub._id,
      region: hub.district,
      qualityGrade: grade,
      specs,
      deliveryOptions: ['SELF_PICKUP', 'DELIVERY'],
      inventoryItem: inv?._id,
    });
  };
  const P: Record<string, any> = {};
  P.bwPellet = await mk(
    'Banswara',
    'PELLET',
    'wheat_straw',
    'Wheat straw biomass pellets (6 mm)',
    9800,
    250,
    'A',
    { moisturePct: 8, calorificKcalPerKg: 3900, ashPct: 7, sizeMm: '6 mm' },
    'Ring-die pellets from dried wheat straw for industrial boilers. Specifications are illustrative demonstration data.',
  );
  P.bmBrick = await mk(
    'Banswara',
    'BRIQUETTE',
    'mustard_stalks',
    'Mustard stalk briquettes',
    8800,
    250,
    'A',
    { moisturePct: 9, calorificKcalPerKg: 4100, ashPct: 5, sizeMm: '90 mm' },
    'Screw-press briquettes from mustard stalks. Specifications are illustrative demonstration data.',
  );
  P.krsPellet = await mk(
    'Kota',
    'PELLET',
    'rice_straw',
    'Rice straw biomass pellets (8 mm)',
    9200,
    250,
    'B',
    { moisturePct: 10, calorificKcalPerKg: 3500, ashPct: 14, sizeMm: '8 mm' },
    'Pellets from dried rice straw; higher ash than wheat straw. Illustrative specifications.',
  );
  P.krhPellet = await mk(
    'Kota',
    'PELLET',
    'rice_husk',
    'Rice husk biomass pellets',
    9500,
    250,
    'A',
    { moisturePct: 8, calorificKcalPerKg: 3600, ashPct: 17, sizeMm: '8 mm' },
    'Rice husk pellets for boilers and kilns. Illustrative specifications.',
  );
  P.krsBrick = await mk(
    'Kota',
    'BRIQUETTE',
    'rice_straw',
    'Rice straw briquettes',
    8200,
    250,
    'B',
    { moisturePct: 11, calorificKcalPerKg: 3400, ashPct: 15, sizeMm: '90 mm' },
    'Briquettes from rice straw. Illustrative specifications.',
  );
  P.jcBrick = await mk(
    'Jodhpur',
    'BRIQUETTE',
    'cotton_stalks',
    'Cotton stalk briquettes',
    8900,
    250,
    'A',
    { moisturePct: 9, calorificKcalPerKg: 4200, ashPct: 6, sizeMm: '90 mm' },
    'High-density briquettes from cotton stalks. Illustrative specifications.',
  );
  P.jmPellet = await mk(
    'Jodhpur',
    'PELLET',
    'mustard_stalks',
    'Mustard stalk biomass pellets',
    9700,
    250,
    'A',
    { moisturePct: 8, calorificKcalPerKg: 4000, ashPct: 6, sizeMm: '6 mm' },
    'Pellets from mustard stalks. Illustrative specifications.',
  );
  // Raw, segregated lots: one marketplace product per (hub, material, quality grade) that holds stock.
  const catName = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.name]));
  const gradeMult: Record<string, number> = { A: 1.1, B: 1, C: 0.85 };
  const lotItems: any[] = await M.InventoryItem.find({ productType: 'RAW_BIOMASS', quantityKg: { $gt: 0 } })
    .populate('hub')
    .sort({ createdAt: 1 })
    .lean();
  for (const it of features().listingMarketplace ? lotItems : []) {
    const key = `${it.hub.district}:${it.category}:${it.grade}`;
    P[key] = await M.Product.create({
      name: `${catName[it.category]} - Grade ${it.grade} (segregated)`,
      productType: 'RAW_BIOMASS',
      category: it.category,
      description: `Segregated ${String(catName[it.category]).toLowerCase()}, quality Grade ${it.grade}, aggregated at ${it.hub.name}. Sold in bulk to biogas and biomass-pellet manufacturers. Specifications are illustrative demonstration data.`,
      imageUrl: '/products/raw.png',
      pricePerTonnePaise:
        Math.round(BASE_PRICES[it.category as keyof typeof BASE_PRICES] * 1.35 * gradeMult[it.grade]) * 1000,
      minOrderKg: 500,
      hub: it.hub._id,
      region: it.hub.district,
      qualityGrade: it.grade,
      specs: { moisturePct: it.category === 'rice_straw' ? 18 : 13 },
      deliveryOptions: ['SELF_PICKUP', 'DELIVERY'],
      inventoryItem: it._id,
    });
  }
  P.cbg = await mk(
    'Kota',
    'CBG_ENQUIRY',
    'mixed_biomass',
    'Compressed Bio-Gas (CBG) - procurement enquiry',
    0,
    1000,
    'A',
    {},
    'CBG is produced by anaerobic digestion and gas upgrading, a separate process from pelletisation. Available by enquiry only in this MVP.',
  );

  // --- B2B orders
  const adminActor = admin as any;
  interface OSpec {
    buyer: number;
    prod: string;
    kg: number;
    mode: 'SELF_PICKUP' | 'DELIVERY';
    to: string;
    ago: number;
  }
  // Legacy processed-fuel orders: only used when a fuel feature is on (their products exist only then).
  const legacyOrders: OSpec[] = [
    { buyer: 0, prod: 'bwPellet', kg: 500, mode: 'DELIVERY', to: 'COMPLETED', ago: 100 },
    { buyer: 4, prod: 'bwPellet', kg: 600, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 82 },
    { buyer: 3, prod: 'bmBrick', kg: 300, mode: 'DELIVERY', to: 'COMPLETED', ago: 70 },
    { buyer: 1, prod: 'krsPellet', kg: 500, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 40 },
    { buyer: 5, prod: 'krhPellet', kg: 600, mode: 'DELIVERY', to: 'COMPLETED', ago: 28 },
    { buyer: 2, prod: 'jcBrick', kg: 400, mode: 'DELIVERY', to: 'COMPLETED', ago: 14 },
    { buyer: 2, prod: 'jmPellet', kg: 300, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 6 },
    { buyer: 0, prod: 'bwPellet', kg: 400, mode: 'DELIVERY', to: 'INVENTORY_RESERVED', ago: 3 },
    { buyer: 7, prod: 'krhPellet', kg: 300, mode: 'SELF_PICKUP', to: 'INVENTORY_RESERVED', ago: 2 },
    { buyer: 6, prod: 'jmPellet', kg: 300, mode: 'SELF_PICKUP', to: 'READY', ago: 2 },
    { buyer: 1, prod: 'krsPellet', kg: 300, mode: 'DELIVERY', to: 'DISPATCHED', ago: 1 },
    { buyer: 3, prod: 'krsBrick', kg: 500, mode: 'DELIVERY', to: 'PLACED', ago: 0 },
  ];
  // Bulk orders of segregated raw waste by manufacturers (lot key = hub:material:grade).
  const rawOrders: OSpec[] = [
    { buyer: 0, prod: 'Banswara:wheat_straw:A', kg: 500, mode: 'DELIVERY', to: 'COMPLETED', ago: 100 },
    { buyer: 4, prod: 'Banswara:wheat_straw:A', kg: 600, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 82 },
    { buyer: 3, prod: 'Banswara:mustard_stalks:B', kg: 500, mode: 'DELIVERY', to: 'COMPLETED', ago: 70 },
    { buyer: 1, prod: 'Kota:rice_straw:B', kg: 500, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 40 },
    { buyer: 5, prod: 'Kota:rice_husk:C', kg: 600, mode: 'DELIVERY', to: 'COMPLETED', ago: 28 },
    { buyer: 2, prod: 'Jodhpur:cotton_stalks:A', kg: 500, mode: 'DELIVERY', to: 'COMPLETED', ago: 14 },
    { buyer: 2, prod: 'Jodhpur:mustard_stalks:A', kg: 500, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 6 },
    { buyer: 0, prod: 'Banswara:wheat_straw:A', kg: 500, mode: 'DELIVERY', to: 'INVENTORY_RESERVED', ago: 3 },
    { buyer: 7, prod: 'Kota:rice_husk:C', kg: 500, mode: 'SELF_PICKUP', to: 'INVENTORY_RESERVED', ago: 2 },
    { buyer: 6, prod: 'Jodhpur:mustard_stalks:A', kg: 500, mode: 'SELF_PICKUP', to: 'READY', ago: 2 },
    { buyer: 1, prod: 'Kota:rice_straw:B', kg: 500, mode: 'DELIVERY', to: 'DISPATCHED', ago: 1 },
    { buyer: 3, prod: 'Jodhpur:wheat_straw:B', kg: 500, mode: 'DELIVERY', to: 'PLACED', ago: 0 },
  ];
  // Cart orders on listing products only exist when the old marketplace flag is on.
  const orders = [
    ...(features().listingMarketplace ? rawOrders : []),
    ...(processedDemo ? legacyOrders : []),
  ];
  for (const o of orders) {
    if (!P[o.prod]) continue; // lot or product not present in this seed
    const stock = await M.InventoryItem.findById(P[o.prod].inventoryItem);
    if (stock && o.kg > availableKg(stock)) continue; // e.g. a lot already consumed by a legacy batch
    const b = buyers[o.buyer];
    const order: any = await placeOrder(b.user._id, {
      items: [{ productId: String(P[o.prod]._id), quantityKg: o.kg }],
      fulfilment: o.mode,
      company: { name: b.company },
      location: { label: 'Plant', district: b.district, state: 'Rajasthan', country: 'IN' },
      preferredDate: daysAgo(o.ago - 4),
      timeSlot: 'MORNING',
      contact: { name: b.user.name, phone: b.user.phone },
      vehicleInfo: o.mode === 'SELF_PICKUP' ? 'RJ 14 XX 0000 (demo)' : undefined,
    });
    const path = [
      'CONFIRMED',
      'READY',
      o.mode === 'DELIVERY' ? 'DISPATCHED' : 'PICKUP_SCHEDULED',
      'COMPLETED',
    ] as const;
    const stop =
      o.to === 'PLACED'
        ? -1
        : o.to === 'INVENTORY_RESERVED'
          ? 0
          : o.to === 'READY'
            ? 1
            : o.to === 'DISPATCHED'
              ? 2
              : 3;
    for (let i = 0; i <= stop; i++) await advanceOrder(order, path[i], adminActor);
    const base = daysAgo(o.ago);
    await backdate(
      M.B2BOrder,
      order._id,
      base,
      o.to === 'COMPLETED' ? { completedAt: new Date(base.getTime() + 4 * DAY) } : {},
    );
  }

  // --- demand-driven bulk orders (the main B2B flow): buyers state a need, BioSnap sources and fulfils it.
  // Created through the real services, then back-dated. Lot stock is consumed by completed orders and allocations.
  interface BulkSpec {
    buyer: number;
    cat: string;
    grade: 'A' | 'B' | 'C';
    kg: number;
    mode: 'SELF_PICKUP' | 'DELIVERY';
    to: 'REQUESTED' | 'UNDER_REVIEW' | 'QUOTED' | 'CONFIRMED' | 'SOURCING' | 'READY' | 'COMPLETED';
    ago: number;
    note?: string;
  }
  const bulk: BulkSpec[] = [
    { buyer: 0, cat: 'wheat_straw', grade: 'A', kg: 1000, mode: 'DELIVERY', to: 'COMPLETED', ago: 100 },
    { buyer: 4, cat: 'wheat_straw', grade: 'A', kg: 1200, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 82 },
    { buyer: 3, cat: 'mustard_stalks', grade: 'B', kg: 800, mode: 'DELIVERY', to: 'COMPLETED', ago: 70 },
    { buyer: 1, cat: 'rice_straw', grade: 'B', kg: 900, mode: 'SELF_PICKUP', to: 'COMPLETED', ago: 40 },
    { buyer: 5, cat: 'rice_husk', grade: 'C', kg: 1000, mode: 'DELIVERY', to: 'COMPLETED', ago: 28 },
    { buyer: 2, cat: 'cotton_stalks', grade: 'A', kg: 900, mode: 'DELIVERY', to: 'COMPLETED', ago: 14 },
    { buyer: 2, cat: 'mustard_stalks', grade: 'A', kg: 1000, mode: 'SELF_PICKUP', to: 'READY', ago: 3 },
    {
      buyer: 0,
      cat: 'wheat_straw',
      grade: 'A',
      kg: 10000,
      mode: 'DELIVERY',
      to: 'SOURCING',
      ago: 4,
      note: 'Quarterly feedstock for our pellet plant (demo)',
    },
    { buyer: 7, cat: 'rice_husk', grade: 'C', kg: 1500, mode: 'DELIVERY', to: 'CONFIRMED', ago: 2 },
    // owned by the demo buyer account so the pitch can show a quotation to review
    { buyer: 0, cat: 'rice_straw', grade: 'A', kg: 1000, mode: 'SELF_PICKUP', to: 'QUOTED', ago: 2 },
    { buyer: 1, cat: 'wheat_straw', grade: 'B', kg: 700, mode: 'DELIVERY', to: 'UNDER_REVIEW', ago: 1 },
    { buyer: 3, cat: 'sawdust', grade: 'A', kg: 500, mode: 'SELF_PICKUP', to: 'REQUESTED', ago: 0 },
    { buyer: 5, cat: 'cotton_stalks', grade: 'A', kg: 1500, mode: 'DELIVERY', to: 'REQUESTED', ago: 0 },
  ];
  const lotMult: Record<string, number> = { A: 1.1, B: 1, C: 0.85 };
  const stages = ['UNDER_REVIEW', 'QUOTED', 'CONFIRMED', 'SOURCING', 'READY', 'COMPLETED'] as const;
  for (const o of bulk) {
    const b = buyers[o.buyer];
    const buyerActor = { _id: b.user._id, role: 'consumer' } as any;
    const order: any = await BO.requestBulkOrder(b.user._id, {
      category: o.cat,
      grade: o.grade,
      quantityKg: o.kg,
      preferredDate: daysAgo(o.ago - 8),
      fulfilment: o.mode,
      location: { label: 'Plant', district: b.district, state: 'Rajasthan', country: 'IN' },
      company: { name: b.company },
      contact: { name: b.user.name, phone: b.user.phone },
      instructions: o.note,
    });
    const reach = o.to === 'REQUESTED' ? -1 : stages.indexOf(o.to);
    if (reach >= 0) await BO.beginReview(order, adminActor);
    if (reach >= 1)
      await BO.quote(
        order,
        {
          pricePerTonnePaise:
            Math.round(BASE_PRICES[o.cat as keyof typeof BASE_PRICES] * 1.35 * lotMult[o.grade]) * 1000,
          validDays: 14,
          note: 'Price for the full quantity, delivery and handling shown separately (demo).',
          promisedDate: daysAgo(o.ago - 6),
        },
        adminActor,
      );
    if (reach >= 2) await BO.respond(order, 'ACCEPT', undefined, buyerActor);
    if (o.to === 'SOURCING') {
      await BO.allocate(order, { auto: true }, adminActor); // whatever stock exists; the rest must be procured
      await BO.startSourcing(
        order,
        {
          plan: 'Procure the balance of Grade A wheat straw from approved farmer listings in Banswara and Udaipur',
          expectedBy: daysAgo(-9),
        },
        adminActor,
      );
    } else if (o.to === 'READY' || o.to === 'COMPLETED') {
      await BO.allocate(order, { auto: true }, adminActor);
      await BO.markReady(order, {}, adminActor);
      if (o.to === 'COMPLETED') await BO.complete(order, adminActor);
    }
    const base = daysAgo(o.ago);
    await backdate(
      M.B2BOrder,
      order._id,
      base,
      o.to === 'COMPLETED' ? { completedAt: new Date(base.getTime() + 6 * DAY) } : {},
    );
  }

  // --- quotations / requirements
  const q1 = await createQuotation(buyers[0].user._id, {
    type: 'BULK',
    productId: P['Banswara:wheat_straw:A'] ? String(P['Banswara:wheat_straw:A']._id) : undefined,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    quantityKg: 20000,
    frequency: 'ONE_TIME',
    deliveryLocation: 'Jaipur',
    notes: 'Quarterly feedstock stock-up for a pellet plant (demo)',
  });
  await brokerQuote(
    q1,
    5600_00,
    'Volume price for 20 t of Grade A wheat straw, delivery extra (demo).',
    adminActor,
  );
  await createQuotation(buyers[1].user._id, {
    type: 'RECURRING',
    productType: 'RAW_BIOMASS',
    category: 'rice_straw',
    quantityKg: 10000,
    frequency: 'MONTHLY',
    deliveryLocation: 'Kota',
    notes: 'Monthly feedstock supply for a biogas plant (demo)',
  });
  await createQuotation(buyers[5].user._id, {
    type: 'REQUIREMENT',
    productType: 'RAW_BIOMASS',
    category: 'rice_husk',
    quantityKg: 15000,
    frequency: 'MONTHLY',
    deliveryLocation: 'Kota',
    targetPricePerTonnePaise: 5000_00,
    notes: 'Standing requirement: dry, low-contamination rice husk (demo)',
  });
  // Processed-fuel enquiries (legacy demo) exist only while FEATURE_PROCESSED_FUEL_SALES is on.
  if (features().processedFuelSales) {
    await createQuotation(buyers[5].user._id, {
      type: 'CBG_ENQUIRY',
      productType: 'CBG_ENQUIRY',
      quantityKg: 5000,
      frequency: 'MONTHLY',
      deliveryLocation: 'Kota',
      notes: 'Interested in CBG for process heat (demo enquiry)',
    });
  }

  // Notifications created while seeding carry "now" timestamps; mark them read so the demo starts clean.
  await M.Notification.updateMany({}, { read: true });
  await M.Notification.updateMany({ user: farmers[0].user._id }, { read: false }).catch(() => undefined);
  clearConfigCache();
}

async function main() {
  await connectDb();
  const reset = process.argv.includes('--reset');
  if (reset) {
    guardReset();
    for (const m of Object.values(M).filter((x: any) => x?.collection) as mongoose.Model<any>[])
      await m.deleteMany({});
    console.log(`Cleared demo collections in "${mongoose.connection.name}".`);
  } else if (await M.User.exists({})) {
    console.log(
      'Database already contains data. Use "npm run seed:reset" to rebuild the demo dataset (dev/demo databases only).',
    );
    return disconnectDb();
  }
  await M.InventoryItem.syncIndexes(); // make sure the per-grade unique index is in place on older databases
  await M.ImpactConfiguration.create({ key: 'default' });
  await seed();
  const counts = Object.fromEntries(
    await Promise.all(
      ['User', 'WasteListing', 'PickupRequest', 'InventoryItem', 'B2BOrder', 'Product', 'Payment'].map(
        async (n) => [n, await (M as any)[n].countDocuments()],
      ),
    ),
  );
  console.log('Seeded demo data:', counts);
  console.log(
    'Demo logins (password Demo@1234): farmer@demo.biosnap.test · buyer@demo.biosnap.test · admin@demo.biosnap.test',
  );
  await disconnectDb();
}
void rnd;
void pick;
void requestPickupFor;
void DEMO_SAMPLES;
void HUB_FOR_DISTRICT;
if (process.argv[1]?.endsWith('run.ts'))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
