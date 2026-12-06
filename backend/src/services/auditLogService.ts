import type { PoolClient } from "pg";

type AuditLogInput = {
  adminUserId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function createAuditLog(client: PoolClient, input: AuditLogInput) {
  const {
    adminUserId,
    action,
    targetType,
    targetId = null,
    details = {},
    ipAddress = null,
    userAgent = null,
  } = input;

  await client.query(
    `
      INSERT INTO admin_audit_logs (
        admin_user_id,
        action,
        target_type,
        target_id,
        details,
        ip_address,
        user_agent
      )
      VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
    `,
    [
      adminUserId,
      action,
      targetType,
      targetId,
      JSON.stringify(details),
      ipAddress,
      userAgent,
    ],
  );
}
