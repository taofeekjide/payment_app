import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { useAuth } from "../context/AuthContext";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormData = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const initialMessage =
    (location.state as { message?: string } | null)?.message ?? "";

  const [serverError, setServerError] = useState("");
  const [successMessage] = useState(initialMessage);
  const [submittedEmail, setSubmittedEmail] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(data: LoginFormData) {
    setServerError("");
    setSubmittedEmail(data.email.trim());

    try {
      await login(data);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : "Unable to log in.",
      );
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      description="Enter your details below to access your PayFlow account."
      footer={
        <p className="text-center text-sm text-slate-500">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Create an account
          </Link>
        </p>
      }
    >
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
          id="password"
          label="Password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Forgot password?
          </Link>
        </div>

        {successMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            {successMessage}
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="space-y-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            <p>{serverError}</p>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
              <Link
                to="/verify-email"
                state={{ email: submittedEmail }}
                className="text-emerald-700 hover:text-emerald-800"
              >
                Verify email
              </Link>

              <Link
                to="/resend-verification"
                state={{ email: submittedEmail }}
                className="text-emerald-700 hover:text-emerald-800"
              >
                Resend verification code
              </Link>
            </div>
          </div>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold shadow-lg shadow-emerald-600/15 hover:bg-emerald-700"
        >
          {isSubmitting ? "Logging in..." : "Log in"}
          {!isSubmitting && <ArrowRight size={18} />}
        </Button>
      </form>
    </AuthLayout>
  );
}
