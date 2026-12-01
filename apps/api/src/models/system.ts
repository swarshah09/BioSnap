import { Schema, model, Types } from 'mongoose';

const base = { timestamps: true } as const;

const notificationSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    titleKey: { type: String, required: true }, // i18n key, translated on the client
    params: Schema.Types.Mixed,
    link: String,
    read: { type: Boolean, default: false },
  },
  base,
);
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
export const Notification = model('Notification', notificationSchema);

const auditSchema = new Schema(
  {
    actor: { type: Types.ObjectId, ref: 'User', index: true },
    actorRole: String,
    action: { type: String, required: true, index: true },
    entity: String,
    entityId: Types.ObjectId,
    meta: Schema.Types.Mixed,
  },
  base,
);
auditSchema.index({ createdAt: -1 });
export const AuditLog = model('AuditLog', auditSchema);
