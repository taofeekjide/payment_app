import { useState } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { Link, useLocation } from "react-router";

import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { apiRequest } from "../services/api";

export function ResendVerificationPage() {
  const location = useLocation();

  const initialEmail =
    (location.state as { email?: string } | null)?.email ?? "";

  const [email, setEmail] = useState(initialEmail);
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError("");
    setSuccessMessage("");

    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      setServerError("Please enter your email address.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await apiRequest<{ message: string }>(
        "/auth/resend-verification",
        {
          method: "POST",
          body: {
            email: normalizedEmail,
          },
        },
      );

      setSuccessMessage(
        response.message ||
          "If an unverified account exists with that email, a new verification code has been sent.",
      );
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Unable to request a new verification code.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Resend verification code"
      description="Enter your email address and we'll send you a new verification code."
      footer={
        <p className="text-center text-sm text-slate-500">
          Already have your code?{" "}
          <Link
            to="/verify-email"
            state={{ email }}
            className="font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Verify your email
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex justify-center pb-1">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Mail size={28} />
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

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            {serverError}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            {successMessage}
          </div>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold shadow-lg shadow-emerald-600/15 hover:bg-emerald-700"
        >
          {isSubmitting ? "Sending..." : "Send verification code"}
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
