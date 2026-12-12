import { useState } from "react";
import { ArrowRight, MailCheck } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";

import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { apiRequest } from "../services/api";

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const initialEmail =
    (location.state as { email?: string } | null)?.email ?? "";

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError("");

    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      setServerError("Please enter your email address.");
      return;
    }

    if (!/^\d{8}$/.test(code)) {
      setServerError("Enter the 8-digit verification code.");
      return;
    }

    setIsSubmitting(true);

    try {
      await apiRequest("/auth/verify-email", {
        method: "POST",
        body: {
          email: normalizedEmail,
          code,
        },
      });

      navigate("/login", {
        replace: true,
        state: {
          message:
            "Your email has been verified successfully. You can now log in.",
        },
      });
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Unable to verify your email. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      description="Enter the 8-digit verification code we sent to your email address."
      footer={
        <p className="text-center text-sm text-slate-500">
          Didn't receive a code?{" "}
          <Link
            to="/resend-verification"
            state={{ email }}
            className="font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Resend verification code
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex justify-center pb-1">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <MailCheck size={28} />
          </div>
        </div>

        <Input
          id="email"
          label="Email address"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <Input
          id="code"
          label="Verification code"
          type="text"
          placeholder="Enter your 8-digit code"
          autoComplete="one-time-code"
          value={code}
          maxLength={8}
          onChange={(event) =>
            setCode(event.target.value.replace(/\D/g, "").slice(0, 8))
          }
        />

        <p className="text-xs leading-5 text-slate-500">
          Your verification code expires after 30 minutes.
        </p>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            {serverError}
          </div>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold shadow-lg shadow-emerald-600/15 hover:bg-emerald-700"
        >
          {isSubmitting ? "Verifying..." : "Verify email"}
          {!isSubmitting && <ArrowRight size={18} />}
        </Button>

        <p className="text-center text-sm text-slate-500">
          <Link
            to="/login"
            className="font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Back to login
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
