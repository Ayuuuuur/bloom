"use client";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import Link from "next/link";
import { Sprout } from "lucide-react";
export function Access({ signup = false }: { signup?: boolean }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { isSubmitting, errors },
  } = useForm<{ name: string; email: string; password: string }>();
  const title = signup ? "Create your account" : "Welcome back";
  const submit = handleSubmit(async (fields) => {
    try {
      if (signup) {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...fields,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });
        if (!response.ok)
          throw new Error("Check your details or sign in with an existing account.");
      }
      const result = await signIn("credentials", {
        email: fields.email,
        password: fields.password,
        redirect: false,
        redirectTo: "/dashboard",
      });
      if (!result?.ok || result.error) throw new Error("Check your email and password.");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError("root", { message: err instanceof Error ? err.message : "Try again." });
    }
  });
  return (
    <main
      className="grid min-h-svh place-items-center bg-cover bg-center p-5"
      style={{ backgroundImage: "url(/images/garden/meadow.webp)" }}
    >
      <form
        onSubmit={submit}
        className="bg-cream/95 shadow-card rounded-card w-full max-w-sm space-y-5 p-8 backdrop-blur"
      >
        <Sprout className="mx-auto text-moss" size={38} />
        <h1 className="text-center font-display text-3xl">{title}</h1>
        {signup && (
          <label className="block">
            Name
            <input
              className="field"
              autoComplete="name"
              required
              maxLength={100}
              {...register("name")}
            />
          </label>
        )}
        <label className="block">
          Email
          <input
            className="field"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            {...register("email")}
          />
        </label>
        <label className="block">
          Password
          <input
            className="field"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={12}
            maxLength={128}
            {...register("password")}
          />
          <small>Use at least 12 characters.</small>
        </label>
        {errors.root && <p role="alert">{errors.root.message}</p>}
        <button
          className="bg-moss w-full cursor-pointer rounded-full py-3 text-white"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Please wait…" : signup ? "Register" : "Sign in"}
        </button>
        <Link
          className="block text-center underline"
          href={signup ? "/login" : "/register"}
        >
          {signup ? "Already registered? Sign in" : "Create an account"}
        </Link>
      </form>
    </main>
  );
}
