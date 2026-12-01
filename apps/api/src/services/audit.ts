import type { Types } from 'mongoose';
import { AuditLog, Notification } from '../models';

/** Append-only trail of important broker actions. */
export async function audit(
  actor: { _id: Types.ObjectId | string; role: string } | undefined,
  action: string,
  entity: string,
  entityId?: unknown,
  meta?: unknown,
) {
  await AuditLog.create({ actor: actor?._id, actorRole: actor?.role, action, entity, entityId, meta });
}

/** In-app notification; `titleKey` is an i18n key translated by the client in the user's language. */
export async function notify(
  user: unknown,
  titleKey: string,
  params?: Record<string, unknown>,
  link?: string,
) {
  await Notification.create({ user, titleKey, params, link });
}
