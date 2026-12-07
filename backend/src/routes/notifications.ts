import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Get notifications with pagination
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const [notificationsResult, countResult] = await Promise.all([
      pool.query(
        `
          SELECT
            id,
            actor_user_id,
            type,
            title,
            message,
            data,
            read_at,
            created_at
          FROM notifications
          WHERE user_id = $1
          ORDER BY created_at DESC
          LIMIT $2 OFFSET $3
        `,
        [userId, limit, offset],
      ),

      pool.query(
        `
          SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE read_at IS NULL)::int AS unread
          FROM notifications
          WHERE user_id = $1
        `,
        [userId],
      ),
    ]);

    return res.json({
      notifications: notificationsResult.rows,
      pagination: {
        page,
        limit,
        total: countResult.rows[0].total,
        totalPages: Math.ceil(countResult.rows[0].total / limit),
      },
      unreadCount: countResult.rows[0].unread,
    });
  } catch (error) {
    next(error);
  }
});

// Get unread notification count
router.get("/unread-count", async (req, res, next) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const result = await pool.query(
      `
        SELECT COUNT(*)::int AS unread_count
        FROM notifications
        WHERE user_id = $1 AND read_at IS NULL
      `,
      [userId],
    );

    return res.json({
      unreadCount: result.rows[0].unread_count,
    });
  } catch (error) {
    next(error);
  }
});

// Mark one notification as read
router.patch("/:id/read", async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    if (!id || !UUID_REGEX.test(id)) {
      return res.status(400).json({
        message: "Invalid notification ID.",
      });
    }

    const result = await pool.query(
      `
        UPDATE notifications
        SET read_at = COALESCE(read_at, NOW())
        WHERE id = $1 AND user_id = $2
        RETURNING id, read_at
      `,
      [id, userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    return res.json({
      message: "Notification marked as read.",
      notification: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

// Mark all notifications as read
router.patch("/read-all", async (req, res, next) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const result = await pool.query(
      `
        UPDATE notifications
        SET read_at = NOW()
        WHERE user_id = $1 AND read_at IS NULL
      `,
      [userId],
    );

    return res.json({
      message: "All notifications marked as read.",
      updatedCount: result.rowCount ?? 0,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
