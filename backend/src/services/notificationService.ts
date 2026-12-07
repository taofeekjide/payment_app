import type { PoolClient } from "pg";

type CreateNotificationInput = {
  userId: string;
  actorUserId?: string | null;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
};

export async function createNotification(
  client: PoolClient,
  input: CreateNotificationInput,
) {
  const { userId, actorUserId = null, type, title, message, data = {} } = input;

  const result = await client.query(
    `
      INSERT INTO notifications (
        user_id,
        actor_user_id,
        type,
        title,
        message,
        data
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      RETURNING *
    `,
    [userId, actorUserId, type, title, message, JSON.stringify(data)],
  );

  return result.rows[0];
}

export async function createNotificationsForUsers(
  client: PoolClient,
  userIds: string[],
  input: Omit<CreateNotificationInput, "userId">,
) {
  const uniqueUserIds = [...new Set(userIds)];

  for (const userId of uniqueUserIds) {
    await createNotification(client, {
      ...input,
      userId,
    });
  }
}
