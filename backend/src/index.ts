import "dotenv/config";
import express from "express";
import cors from "cors";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import walletRouter from "./routes/wallet.js";
import transferRouter from "./routes/transfer.js";
import adminRouter from "./routes/admin.js";
import notificationsRouter from "./routes/notifications.js";

import { pool } from "./db.js";
import authRouter from "./routes/auth.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!SESSION_SECRET) {
  throw new Error("SESSION_SECRET is missing from .env");
}

const PgSession = connectPgSimple(session);

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);

app.use(express.json());

app.use(
  session({
    name: "payment_app.sid",
    store: new PgSession({
      pool,
      createTableIfMissing: true,
    }),
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24,
    },
  }),
);

app.use(async (req, res, next) => {
  const userId = req.session.userId;

  if (!userId) {
    return next();
  }

  try {
    const result = await pool.query("SELECT status FROM users WHERE id = $1", [
      userId,
    ]);

    const user = result.rows[0];

    if (!user || user.status !== "active") {
      return req.session.destroy((error) => {
        res.clearCookie("payment_app.sid");

        if (error) {
          return next(error);
        }

        return res.status(403).json({
          message: "Your account is suspended or unavailable.",
        });
      });
    }

    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRouter);
app.use("/api/wallet", walletRouter);
app.use("/api/wallet/transfers", transferRouter);
app.use("/api/admin", adminRouter);
app.use("/api/notifications", notificationsRouter);

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
