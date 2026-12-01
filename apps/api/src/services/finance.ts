import { safePct } from '@biosnap/shared';

// FINANCIAL DEFINITIONS (see docs/BUSINESS_MODEL.md)
//  revenue                = completed B2B sales, excluding the pass-through tax
//  receivables            = confirmed-but-not-completed order value (money promised, not yet recognised)
//  procurement cost       = verified farmer payouts
//  direct operating cost  = procurement + logistics (pickup + delivery) + processing + other direct costs
//  COGS (associated cost) = landed cost of the stock actually SOLD (so unsold inventory is not charged to margin)
//  gross contribution     = revenue - COGS - delivery cost         (NOT net profit: no overheads, salaries, tax, interest)
//  gross contribution %   = gross contribution / revenue x 100      (0 when revenue is 0)

export interface FinanceInputs {
  revenuePaise: number;
  receivablesPaise: number;
  procurementPaise: number;
  pickupLogisticsPaise: number;
  deliveryLogisticsPaise: number;
  processingPaise: number;
  otherDirectPaise: number;
  cogsPaise: number;
  inventoryValuePaise: number;
  farmerPaidPaise: number;
}

export function computeFinance(i: FinanceInputs) {
  const directOperatingCostPaise =
    i.procurementPaise +
    i.pickupLogisticsPaise +
    i.deliveryLogisticsPaise +
    i.processingPaise +
    i.otherDirectPaise;
  const grossContributionPaise = i.revenuePaise - i.cogsPaise - i.deliveryLogisticsPaise;
  return {
    ...i,
    directOperatingCostPaise,
    grossContributionPaise,
    grossContributionMarginPct: Math.round(safePct(grossContributionPaise, i.revenuePaise) * 10) / 10,
    farmerPayablePaise: Math.max(0, i.procurementPaise - i.farmerPaidPaise),
  };
}
