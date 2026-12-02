import {
  B2BOrder,
  InventoryItem,
  Payment,
  PickupRequest,
  ProcessingBatch,
  User,
  WasteListing,
  WasteScan,
  SellerProfile,
} from '../models';
import { computeFinance } from './finance';
import { getConfig } from './platformConfig';
import { supplyGaps } from './bulkOrderService';

// Every number on the broker dashboards comes from here, calculated from real records (seeded or user-created).

const sum = (f: string) => ({ $sum: { $ifNull: [f, 0] } });
const VERIFIED = ['WEIGHT_VERIFIED', 'SETTLED'];
const OPEN_ORDERS = [
  'CONFIRMED',
  'SOURCING',
  'INVENTORY_RESERVED',
  'READY',
  'PICKUP_SCHEDULED',
  'DISPATCHED',
];
const COLLECTED_OR_LATER = ['COLLECTED', 'WEIGHT_VERIFIED', 'COMPLETED'];

export async function financeSummary() {
  const [rev, recv, proc, paid, pick, batches, inv] = await Promise.all([
    B2BOrder.aggregate([
      { $match: { status: 'COMPLETED' } },
      {
        $group: {
          _id: null,
          revenue: sum('$pricing.subtotalPaise'),
          transport: sum('$pricing.transportPaise'),
          additional: sum('$pricing.additionalPaise'),
          cogs: sum('$cogsPaise'),
          delivery: sum('$logisticsCostPaise'),
          count: { $sum: 1 },
        },
      },
    ]),
    B2BOrder.aggregate([
      { $match: { status: { $in: OPEN_ORDERS } } },
      {
        $group: {
          _id: null,
          v: {
            $sum: { $add: ['$pricing.subtotalPaise', '$pricing.transportPaise', '$pricing.additionalPaise'] },
          },
        },
      },
    ]),
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      { $group: { _id: null, v: sum('$verification.finalPayoutPaise'), kg: sum('$verification.netKg') } },
    ]),
    Payment.aggregate([{ $match: { status: 'PAID' } }, { $group: { _id: null, v: sum('$amountPaise') } }]),
    PickupRequest.aggregate([
      { $match: { status: { $in: COLLECTED_OR_LATER } } },
      { $group: { _id: null, v: sum('$transportCostPaise') } },
    ]),
    ProcessingBatch.aggregate([
      { $match: { stage: { $ne: 'CANCELLED' } } },
      { $group: { _id: null, processing: sum('$processingCostPaise'), other: sum('$otherCostPaise') } },
    ]),
    InventoryItem.aggregate([
      { $group: { _id: null, v: { $sum: { $multiply: ['$quantityKg', '$avgCostPaisePerKg'] } } } },
    ]),
  ]);
  const r = rev[0] ?? {};
  return {
    completedOrders: r.count ?? 0,
    ...computeFinance({
      revenuePaise: (r.revenue ?? 0) + (r.transport ?? 0) + (r.additional ?? 0),
      receivablesPaise: recv[0]?.v ?? 0,
      procurementPaise: proc[0]?.v ?? 0,
      pickupLogisticsPaise: pick[0]?.v ?? 0,
      deliveryLogisticsPaise: r.delivery ?? 0,
      processingPaise: batches[0]?.processing ?? 0,
      otherDirectPaise: batches[0]?.other ?? 0,
      cogsPaise: r.cogs ?? 0,
      inventoryValuePaise: Math.round(inv[0]?.v ?? 0),
      farmerPaidPaise: paid[0]?.v ?? 0,
    }),
  };
}

export async function impactSummary() {
  const cfg = await getConfig();
  const [col, farmers, batches, pellets, buyers, collections, rawSold] = await Promise.all([
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      { $group: { _id: null, kg: sum('$verification.netKg'), earn: sum('$verification.finalPayoutPaise') } },
    ]),
    SellerProfile.countDocuments(),
    ProcessingBatch.aggregate([
      { $match: { stage: 'COMPLETED' } },
      { $group: { _id: null, inKg: sum('$inputKg'), outKg: sum('$actualOutputKg') } },
    ]),
    B2BOrder.aggregate([
      { $match: { status: 'COMPLETED' } },
      { $unwind: '$items' },
      { $match: { 'items.productType': { $in: ['PELLET', 'BRIQUETTE'] } } },
      { $group: { _id: null, kg: sum('$items.quantityKg') } },
    ]),
    B2BOrder.distinct('buyer', { status: 'COMPLETED' }),
    PickupRequest.countDocuments({ status: 'COMPLETED' }),
    B2BOrder.aggregate([
      { $match: { status: 'COMPLETED' } },
      { $unwind: '$items' },
      { $match: { 'items.productType': 'RAW_BIOMASS' } },
      { $group: { _id: null, kg: sum('$items.quantityKg') } },
    ]),
  ]);
  const collectedKg = col[0]?.kg ?? 0;
  const fuelSoldKg = pellets[0]?.kg ?? 0;
  const i = cfg.impact;
  const burnAvoidedKg = collectedKg * i.burnAvoidedShare;
  return {
    verified: {
      farmers,
      farmerEarningsPaise: col[0]?.earn ?? 0,
      residueCollectedKg: Math.round(collectedKg),
      completedCollections: collections,
      biomassProcessedKg: Math.round(batches[0]?.inKg ?? 0), // only non-zero when manufacturing is on
      wasteSoldKg: Math.round(rawSold[0]?.kg ?? 0), // segregated waste sold in bulk to manufacturers
      industrialBuyersServed: buyers.length,
    },
    // MODELLED, not measured: derived from the configurable factors in ImpactConfiguration.
    modelled: {
      residueBurningAvoidedKg: Math.round(burnAvoidedKg),
      emissionsAvoidedKgCo2e: Math.round((burnAvoidedKg / 1000) * i.co2ePerTonneResidueBurnedKg),
      fossilFuelDisplacedKgCoal: Math.round(fuelSoldKg * i.coalDisplacementRatio),
      fuelEmissionsAvoidedKgCo2e: Math.round(
        (fuelSoldKg / 1000) * i.coalDisplacementRatio * i.co2ePerTonneCoalKg,
      ),
    },
    assumptions: i,
    disclaimer:
      'Modelled estimates from configurable assumptions. They are not verified emission reductions and not carbon credits.',
  };
}

export async function dashboard() {
  const [
    farmers,
    buyers,
    activeListings,
    pendingPickups,
    completedPickups,
    rawInv,
    procInv,
    activeOrders,
    fin,
    impact,
    collected,
    delivered,
    sold,
    rawByGrade,
    rawLots,
    bulkByStatus,
    gaps,
  ] = await Promise.all([
    User.countDocuments({ role: 'seller' }),
    User.countDocuments({ role: 'consumer' }),
    WasteListing.countDocuments({
      status: { $in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PICKUP_SCHEDULED'] },
    }),
    PickupRequest.countDocuments({
      status: { $in: ['REQUESTED', 'UNDER_REVIEW', 'CONFIRMED', 'VEHICLE_ASSIGNED', 'ON_THE_WAY'] },
    }),
    PickupRequest.countDocuments({ status: 'COMPLETED' }),
    InventoryItem.aggregate([
      { $match: { productType: 'RAW_BIOMASS' } },
      { $group: { _id: null, kg: sum('$quantityKg') } },
    ]),
    InventoryItem.aggregate([
      { $match: { productType: { $in: ['PELLET', 'BRIQUETTE'] } } },
      { $group: { _id: null, kg: sum('$quantityKg'), reserved: sum('$reservedKg') } },
    ]),
    B2BOrder.countDocuments({ status: { $nin: ['COMPLETED', 'CANCELLED', 'REJECTED'] } }),
    financeSummary(),
    impactSummary(),
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      { $group: { _id: null, kg: sum('$verification.netKg') } },
    ]),
    WasteListing.aggregate([
      { $match: { 'hubDelivery.at': { $exists: true } } },
      { $group: { _id: null, kg: sum('$verification.netKg') } },
    ]),
    B2BOrder.aggregate([
      { $match: { status: 'COMPLETED' } },
      { $unwind: '$items' },
      { $match: { 'items.productType': 'RAW_BIOMASS' } },
      { $group: { _id: null, kg: sum('$items.quantityKg') } },
    ]),
    InventoryItem.aggregate([
      { $match: { productType: 'RAW_BIOMASS' } },
      { $group: { _id: '$grade', kg: sum('$quantityKg'), reserved: sum('$reservedKg') } },
      { $sort: { _id: 1 } },
    ]),
    InventoryItem.countDocuments({ productType: 'RAW_BIOMASS', quantityKg: { $gt: 0 } }),
    B2BOrder.aggregate([
      { $match: { flow: 'BULK_REQUEST' } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    supplyGaps(),
  ]);
  const bulk = (st: string) => bulkByStatus.find((b: any) => b._id === st)?.count ?? 0;
  const rawReservedKg = rawByGrade.reduce((a: number, g: any) => a + g.reserved, 0);
  return {
    // Demand-driven bulk orders: the broker's work queue and where supply is short.
    bulkOrders: {
      requested: bulk('REQUESTED'),
      underReview: bulk('UNDER_REVIEW'),
      quoted: bulk('QUOTED'),
      confirmed: bulk('CONFIRMED'),
      sourcing: bulk('SOURCING'),
      ready: bulk('READY'),
      completed: bulk('COMPLETED'),
      awaitingAction: bulk('REQUESTED') + bulk('UNDER_REVIEW') + bulk('CONFIRMED'),
      shortfallKg: gaps.reduce((a, g) => a + g.shortfallKg, 0),
      gaps: gaps.slice(0, 6),
    },
    // Collection -> segregation -> aggregation -> storage -> bulk resale (all from real records)
    operations: {
      collectedKg: Math.round(collected[0]?.kg ?? 0),
      atHubKg: Math.round(delivered[0]?.kg ?? 0),
      storedKg: Math.round(rawInv[0]?.kg ?? 0),
      reservedKg: Math.round(rawReservedKg),
      soldKg: Math.round(sold[0]?.kg ?? 0),
      lots: rawLots,
      byGrade: rawByGrade.map((g: any) => ({
        grade: g._id,
        kg: Math.round(g.kg),
        reservedKg: Math.round(g.reserved),
      })),
    },
    farmers,
    buyers,
    activeListings,
    pendingPickups,
    completedPickups,
    totalCollectedKg: Math.round(collected[0]?.kg ?? 0),
    rawInventoryKg: Math.round(rawInv[0]?.kg ?? 0),
    processedInventoryKg: Math.round(procInv[0]?.kg ?? 0),
    processedReservedKg: Math.round(procInv[0]?.reserved ?? 0),
    activeOrders,
    finance: fin,
    farmerEarningsPaise: impact.verified.farmerEarningsPaise,
  };
}

const monthFmt = (f: string) => ({ $dateToString: { format: '%Y-%m', date: f } });

export async function charts() {
  const [proc, sales, costs, cat, region, pickups, listings] = await Promise.all([
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      {
        $group: {
          _id: monthFmt('$verification.verifiedAt'),
          kg: sum('$verification.netKg'),
          spendPaise: sum('$verification.finalPayoutPaise'),
        },
      },
      { $sort: { _id: 1 } },
    ]),
    B2BOrder.aggregate([
      { $match: { status: 'COMPLETED' } },
      {
        $group: {
          _id: monthFmt('$completedAt'),
          revenuePaise: {
            $sum: { $add: ['$pricing.subtotalPaise', '$pricing.transportPaise', '$pricing.additionalPaise'] },
          },
          cogsPaise: sum('$cogsPaise'),
          deliveryPaise: sum('$logisticsCostPaise'),
        },
      },
      { $sort: { _id: 1 } },
    ]),
    ProcessingBatch.aggregate([
      { $match: { stage: 'COMPLETED' } },
      {
        $group: {
          _id: monthFmt('$completedAt'),
          processingPaise: { $sum: { $add: ['$processingCostPaise', '$otherCostPaise'] } },
        },
      },
    ]),
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      { $group: { _id: '$category', kg: sum('$verification.netKg') } },
      { $sort: { kg: -1 } },
    ]),
    WasteListing.aggregate([
      { $match: { status: { $in: VERIFIED } } },
      { $group: { _id: '$district', kg: sum('$verification.netKg'), farmers: { $addToSet: '$seller' } } },
      { $project: { kg: 1, farmers: { $size: '$farmers' } } },
      { $sort: { kg: -1 } },
    ]),
    PickupRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    WasteListing.find({
      status: { $in: VERIFIED },
      'estimatedKg.max': { $gt: 0 },
      'verification.netKg': { $gt: 0 },
    })
      .select('code category estimatedKg verification.netKg')
      .sort({ 'verification.verifiedAt': -1 })
      .limit(30)
      .lean(),
  ]);
  const months = [...new Set([...proc.map((x) => x._id), ...sales.map((x) => x._id)])].sort();
  const get = <T extends { _id: string }>(arr: T[], m: string) => arr.find((x) => x._id === m);
  const monthly = months.map((m) => {
    const s = get(sales, m) as any;
    const p = get(proc, m) as any;
    const c = get(costs, m) as any;
    return {
      month: m,
      procuredKg: Math.round(p?.kg ?? 0),
      procurementPaise: p?.spendPaise ?? 0,
      revenuePaise: s?.revenuePaise ?? 0,
      directCostPaise: (s?.cogsPaise ?? 0) + (s?.deliveryPaise ?? 0),
      processingPaise: c?.processingPaise ?? 0,
    };
  });
  const accuracy = listings.map((l: any) => {
    const mid = (l.estimatedKg.min + l.estimatedKg.max) / 2;
    const net = l.verification.netKg;
    return {
      code: l.code,
      estimatedKg: Math.round(mid),
      verifiedKg: Math.round(net),
      accuracyPct: Math.max(0, Math.round(100 - (Math.abs(net - mid) / net) * 100)),
      withinRange: net >= l.estimatedKg.min && net <= l.estimatedKg.max,
    };
  });
  const pickupTotal = pickups.reduce((s, p) => s + p.count, 0);
  const done = pickups.find((p) => p._id === 'COMPLETED')?.count ?? 0;
  return {
    monthly,
    categoryDistribution: cat.map((c) => ({ category: c._id, kg: Math.round(c.kg) })),
    regionalSupply: region.map((r) => ({ district: r._id, kg: Math.round(r.kg), farmers: r.farmers })),
    pickupStatus: pickups.map((p) => ({ status: p._id, count: p.count })),
    pickupCompletionRatePct: pickupTotal ? Math.round((done / pickupTotal) * 100) : 0,
    aiAccuracy: {
      points: accuracy,
      averageAccuracyPct: accuracy.length
        ? Math.round(accuracy.reduce((s, a) => s + a.accuracyPct, 0) / accuracy.length)
        : 0,
      withinRangePct: accuracy.length
        ? Math.round((accuracy.filter((a) => a.withinRange).length / accuracy.length) * 100)
        : 0,
      sample: accuracy.length,
    },
  };
}

/** Estimated-vs-verified difference for a single listing (shown on the weight verification screen). */
export const estimationDelta = (listing: any) => {
  const mid = listing.estimatedKg ? (listing.estimatedKg.min + listing.estimatedKg.max) / 2 : null;
  const net = listing.verification?.netKg;
  if (!mid || !net) return null;
  return {
    estimatedMidKg: mid,
    verifiedKg: net,
    differenceKg: Math.round((net - mid) * 10) / 10,
    differencePct: Math.round(((net - mid) / mid) * 1000) / 10,
  };
};
void WasteScan;
