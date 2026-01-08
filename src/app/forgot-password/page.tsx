"use client";
import React, { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "@/firebase";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.endsWith("@nitt.edu")) {
      toast.error("Please use your NITT email (rollnumber@nitt.edu)");
      return;
    }

    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      toast.success("Password reset link sent to your NITT email!");
      setEmail("");
    } catch (error: unknown) {
      console.error(error);
      const message =
        error instanceof Error ? error.message : String(error) || "Unknown error";
      toast.error(`Error sending reset link. ${message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-screen bg-gray-100">
      <form
        onSubmit={handleReset}
        className="bg-white shadow-md rounded-xl p-8 w-full max-w-sm"
      >
        <h2 className="text-2xl font-bold mb-4 text-center">
          Forgot Password
        </h2>

        <label className="block mb-2 text-sm font-medium">NITT Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="rollnumber@nitt.edu"
          className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
          required
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-lg"
        >
          {loading ? "Sending..." : "Send Reset Link"}
        </button>
        <div className="mt-4 text-center">
            <a
              href="/login"
              className="text-sm text-blue-600 hover:underline"
            >
             Login
            </a>
          </div>
      </form>
    </div>
  );
}