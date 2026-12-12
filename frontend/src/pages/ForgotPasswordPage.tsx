import { useState } from "react";
import { ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { Link } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { apiRequest } from "../services/api.js";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

type FormData = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(data: FormData) {
    setServerError("");

    try {
      await apiRequest("/auth/forgot-password", {
        method: "POST",
        body: data,
      });

      setSuccess(true);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Unable to process your request. Please try again.",
      );
    }
  }

  return (
    <AuthLayout
      title={success ? "Check your email" : "Forgot your password?"}
      description={
        success
          ? "If an account exists with that email, a password reset code has been sent."
          : "Enter the email address associated with your PayFlow account. We'll send you an 8-digit password reset code."
      }
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          <ArrowLeft size={16} />
          Back to login
        </Link>
      }
    >
      {success ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle2 className="text-emerald-600" size={34} />
          </div>

          <div>
            <h3 className="font-semibold text-slate-900">
              Password reset code requested
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Check your inbox for your 8-digit code. It expires in 30 minutes.
              Remember to check your spam folder too.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => setSuccess(false)}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold hover:bg-emerald-700"
          >
            Try another email
          </Button>

          <Link
            to="/reset-password"
            className="block text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            I already have a reset code
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <Input
            id="email"
            label="Email address"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            error={errors.email?.message}
            {...register("email")}
          />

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
            <Mail size={18} />
            {isSubmitting ? "Sending..." : "Send reset code"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
