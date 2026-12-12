import { useState } from "react";
import { ArrowRight, CheckCircle2, LockKeyhole } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { apiRequest } from "../services/api.js";

const schema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    code: z.string().regex(/^\d{8}$/, "Enter your 8-digit reset code."),
    password: z
      .string()
      .min(8, "Password must contain at least 8 characters.")
      .max(200, "Password is too long."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type FormData = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const navigate = useNavigate();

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
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: {
          email: data.email,
          code: data.code,
          password: data.password,
        },
      });

      setSuccess(true);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Unable to reset your password. Please try again.",
      );
    }
  }

  return (
    <AuthLayout
      title={success ? "Password updated!" : "Create a new password"}
      description={
        success
          ? "Your PayFlow password has been changed successfully."
          : "Enter the reset code sent to your email and choose a new password."
      }
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          Back to login
        </Link>
      }
    >
      {success ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle2 className="text-emerald-600" size={34} />
          </div>

          <p className="text-sm leading-6 text-slate-500">
            Your password is now updated. You can log in using your new
            password.
          </p>

          <Button
            type="button"
            onClick={() => navigate("/login", { replace: true })}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold hover:bg-emerald-700"
          >
            Continue to login
            <ArrowRight size={18} />
          </Button>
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

          <Input
            id="code"
            label="8-digit reset code"
            type="text"
            inputMode="numeric"
            placeholder="Enter your reset code"
            autoComplete="one-time-code"
            maxLength={8}
            error={errors.code?.message}
            {...register("code")}
          />

          <Input
            id="password"
            label="New password"
            type="password"
            placeholder="Enter your new password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register("password")}
          />

          <Input
            id="confirmPassword"
            label="Confirm new password"
            type="password"
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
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
            <LockKeyhole size={18} />
            {isSubmitting ? "Updating password..." : "Reset password"}
          </Button>

          <p className="text-center text-sm text-slate-500">
            Didn't receive a code?{" "}
            <Link
              to="/forgot-password"
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Request another
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
