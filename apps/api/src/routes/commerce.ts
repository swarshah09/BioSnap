import { Router } from 'express';
import { z } from 'zod';
import {
  OrderCreateSchema,
  ORDER_STATUSES,
  PRODUCT_TYPES,
  RAW_PRODUCT_TYPES,
  isProcessedProductType,
  QuotationCreateSchema,
  BIOMASS_SLUGS,
  QUOTATION_STATUSES,
} from '@biosnap/shared';
import { assertOwnerOrBroker, authenticate, isBroker, requireRole } from '../middleware/auth';
import { B2BOrder, ConsumerProfile, Product, Quotation, User } from '../models';
import * as O from '../services/orderService';
import * as Q from '../services/quotationService';
import { availableKg, ensureItem } from '../services/inventoryService';
import { audit } from '../services/audit';
import { notFound } from '../utils/errors';
import { featureDisabled, isEnabled, requireFeature } from '../config/features';
import { presentForBuyer } from '../services/bulkOrderService';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

// ------------------------------------------------------------------ products (public catalogue)
export const productsRouter = Router();
// The listing-based marketplace is switched off (FEATURE_LISTING_MARKETPLACE): buyers place bulk orders instead.
productsRouter.use(requireFeature('listingMarketplace'));
const presentProduct = (p: any) => {
  const inv = p.inventoryItem;
  const avail = inv ? Math.floor(availableKg(inv)) : null;
  const availability =
    p.productType === 'CBG_ENQUIRY'
      ? 'ENQUIRY_ONLY'
      : avail === 0
        ? 'OUT_OF_STOCK'
        : avail != null && avail < p.minOrderKg * 3
          ? 'LOW_STOCK'
          : 'IN_STOCK';
  const { inventoryItem, ...rest } = p;
  return { ...rest, availableKg: avail, availability, hubName: p.hub?.name, hubDistrict: p.hub?.district };
};
productsRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = { active: true };
    // Processed fuels (pellets, briquettes, CBG) are sold only when FEATURE_PROCESSED_FUEL_SALES is on.
    const allowedTypes: readonly string[] = isEnabled('processedFuelSales')
      ? PRODUCT_TYPES
      : RAW_PRODUCT_TYPES;
    q.productType =
      req.query.type && PRODUCT_TYPES.includes(req.query.type as any)
        ? allowedTypes.includes(String(req.query.type))
          ? req.query.type
          : { $in: [] }
        : { $in: allowedTypes };
    if (req.query.category && BIOMASS_SLUGS.includes(req.query.category as any))
      q.category = req.query.category;
    if (req.query.grade) q.qualityGrade = req.query.grade;
    if (req.query.hub) q.hub = req.query.hub;
    if (req.query.region) q.region = req.query.region;
    if (req.query.maxPrice)
      q.pricePerTonnePaise = { ...(q.pricePerTonnePaise ?? {}), $lte: Number(req.query.maxPrice) };
    if (req.query.minPrice)
      q.pricePerTonnePaise = { ...(q.pricePerTonnePaise ?? {}), $gte: Number(req.query.minPrice) };
    if (req.query.q) q.name = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const rows = await Product.find(q)
      .populate('inventoryItem')
      .populate('hub', 'name district')
      .sort({ productType: 1, name: 1 })
      .lean();
    let items = rows.map(presentProduct);
    if (req.query.availability === 'in_stock')
      items = items.filter((i) => i.availability === 'IN_STOCK' || i.availability === 'LOW_STOCK');
    if (req.query.minQty)
      items = items.filter((i) => i.availableKg == null || i.availableKg >= Number(req.query.minQty));
    ok(res, items.slice(skip, skip + limit), 200, { page, limit, total: items.length });
  }),
);
productsRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const p = await Product.findById(objectId(req.params.id, 'Product'))
      .populate('inventoryItem')
      .populate('hub', 'name district lat lng')
      .lean();
    if (!p || (isProcessedProductType(p.productType) && !isEnabled('processedFuelSales')))
      throw notFound('Product');
    ok(res, presentProduct(p));
  }),
);
productsRouter.post(
  '/',
  authenticate,
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().min(3).max(100),
        productType: z.enum(PRODUCT_TYPES),
        category: z.enum(BIOMASS_SLUGS),
        description: z.string().max(600).optional(),
        imageUrl: z.string().max(200).optional(),
        pricePerTonnePaise: z.number().int().min(0),
        minOrderKg: z.number().positive().default(1000),
        hubId: z.string().optional(),
        qualityGrade: z.enum(['A', 'B', 'C']).default('A'),
        deliveryOptions: z.array(z.enum(['SELF_PICKUP', 'DELIVERY'])).default(['SELF_PICKUP', 'DELIVERY']),
      }),
      req.body,
    );
    if (isProcessedProductType(d.productType) && !isEnabled('processedFuelSales'))
      throw featureDisabled('processedFuelSales');
    const inv =
      d.hubId && d.productType !== 'CBG_ENQUIRY'
        ? await ensureItem({
            hub: d.hubId,
            productType: d.productType,
            category: d.category,
            grade: d.qualityGrade, // stock is segregated by material AND quality grade
          })
        : undefined;
    const p = await Product.create({ ...d, hub: d.hubId, inventoryItem: inv?._id });
    await audit(req.user, 'product.create', 'Product', p._id);
    ok(res, p, 201);
  }),
);
productsRouter.patch(
  '/:id',
  authenticate,
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        pricePerTonnePaise: z.number().int().min(0).optional(),
        minOrderKg: z.number().positive().optional(),
        active: z.boolean().optional(),
        description: z.string().max(600).optional(),
      }),
      req.body,
    );
    const p = await Product.findByIdAndUpdate(objectId(req.params.id, 'Product'), d, { new: true });
    if (!p) throw notFound('Product');
    await audit(req.user, 'product.update', 'Product', p._id, d); // existing orders keep their own price snapshot
    ok(res, p);
  }),
);

// ------------------------------------------------------------------ orders
export const ordersRouter = Router();
ordersRouter.use(authenticate);
async function loadOrder(req: any) {
  const o = await B2BOrder.findById(objectId(req.params.id, 'Order'));
  if (!o) throw notFound('Order');
  assertOwnerOrBroker(o.buyer, req.user);
  return o;
}
ordersRouter.post(
  '/quote',
  requireFeature('listingMarketplace'),
  requireRole('consumer'),
  wrap(async (req, res) => {
    const d = parse(OrderCreateSchema.pick({ items: true, fulfilment: true, location: true }), req.body);
    const { lines, ...rest } = await O.priceOrder(d);
    ok(res, { ...rest, lines });
  }),
);
ordersRouter.post(
  '/',
  requireFeature('listingMarketplace'),
  requireRole('consumer'),
  wrap(async (req, res) =>
    ok(res, await O.placeOrder(req.user._id, parse(OrderCreateSchema, req.body)), 201),
  ),
);
ordersRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = isBroker(req.user) ? {} : { buyer: req.user._id };
    // Brokers: this list is the cart-checkout (marketplace) flow; demand-driven orders live under /bulk-orders.
    if (isBroker(req.user) && req.query.flow !== 'ALL') q.flow = { $ne: 'BULK_REQUEST' };
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    const [rows, total] = await Promise.all([
      B2BOrder.find(q).populate('buyer', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
      B2BOrder.countDocuments(q),
    ]);
    // Buyers never receive internal fields (stock lots, costs, sourcing): allow-list presenter.
    ok(
      res,
      rows.map((o) => (isBroker(req.user) ? o.toObject() : presentForBuyer(o))),
      200,
      { page, limit, total },
    );
  }),
);
ordersRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const o = await loadOrder(req);
    ok(res, isBroker(req.user) ? o.toObject() : presentForBuyer(o));
  }),
);
ordersRouter.get(
  '/:id/invoice',
  wrap(async (req, res) => {
    const o = await loadOrder(req);
    const buyer = await User.findById(o.buyer).lean();
    res.setHeader('Content-Disposition', `attachment; filename="demo-invoice-${o.code}.html"`);
    res
      .type('html')
      .send(O.renderInvoice(o.toObject(), { name: buyer?.name ?? '', email: buyer?.email ?? '' }));
  }),
);
ordersRouter.post(
  '/:id/cancel',
  requireRole('consumer'),
  wrap(async (req, res) => ok(res, await O.buyerCancel(await loadOrder(req), req.user))),
);
ordersRouter.post(
  '/:id/advance',
  requireRole('broker'),
  wrap(async (req, res) => {
    const { to } = parse(z.object({ to: z.enum(ORDER_STATUSES) }), req.body);
    ok(res, await O.advanceOrder(await loadOrder(req), to, req.user));
  }),
);

// ------------------------------------------------------------------ quotations & requirements
export const quotationsRouter = Router();
quotationsRouter.use(authenticate);
async function loadQuote(req: any) {
  const q = await Quotation.findById(objectId(req.params.id, 'Quotation'));
  if (!q) throw notFound('Quotation');
  assertOwnerOrBroker(q.buyer, req.user);
  return q;
}
quotationsRouter.post(
  '/',
  requireRole('consumer'),
  wrap(async (req, res) =>
    ok(res, await Q.createQuotation(req.user._id, parse(QuotationCreateSchema, req.body)), 201),
  ),
);
quotationsRouter.get(
  '/',
  wrap(async (req, res) => {
    const q: any = isBroker(req.user) ? {} : { buyer: req.user._id };
    if (req.query.status && QUOTATION_STATUSES.includes(req.query.status as any)) q.status = req.query.status;
    if (req.query.type) q.type = req.query.type;
    ok(
      res,
      await Quotation.find(q)
        .populate('buyer', 'name')
        .populate('product', 'name')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    );
  }),
);
quotationsRouter.post(
  '/:id/quote',
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({ pricePerTonnePaise: z.number().int().positive(), note: z.string().max(300).optional() }),
      req.body,
    );
    ok(res, await Q.brokerQuote(await loadQuote(req), d.pricePerTonnePaise, d.note, req.user));
  }),
);
quotationsRouter.post(
  '/:id/respond',
  wrap(async (req, res) => {
    const { to } = parse(z.object({ to: z.enum(['ACCEPTED', 'REJECTED', 'EXPIRED']) }), req.body);
    ok(res, await Q.respond(await loadQuote(req), to, req.user));
  }),
);
void ConsumerProfile;
