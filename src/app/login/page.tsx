"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { auth } from "@/firebase"; // adjust if your path differs

export default function LoginPage() {
  const router = useRouter();
  const [rollNumber, setRollNumber] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [resetMsg, setResetMsg] = useState<string>("");

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setResetMsg("");
    setLoading(true);

    try {
      const formattedRoll = rollNumber.trim().toLowerCase();
      const email = `${formattedRoll}@nitt.edu`;

      const cred = await signInWithEmailAndPassword(auth, email, password);
const idToken = await cred.user.getIdToken();

const res = await fetch("/api/session/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ idToken }),
});

if (!res.ok) {
  setError("Login succeeded but session could not be established. Try again.");
  setLoading(false);
  return;
}

console.log(`✅ Login successful for ${formattedRoll}`);
router.push("/dashboard");

      router.push("/dashboard");
    } catch (err: unknown) {
      if (err instanceof Error) {
        console.error("Login error:", err.message);
        setError("Invalid roll number or password. Please try again.");
      } else {
        setError("Unexpected error. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    setResetMsg("");

    if (!rollNumber) {
      setError("Please enter your roll number before requesting a reset.");
      return;
    }

    try {
      const formattedRoll = rollNumber.trim().toLowerCase();
      const email = `${formattedRoll}@nitt.edu`;
      await sendPasswordResetEmail(auth, email);

      setResetMsg("✅ Password reset email sent successfully!");
    } catch (err: unknown) {
      if (err instanceof Error) {
        console.error("Password reset error:", err.message);
        setError("Unable to send reset email. Please check your roll number.");
      } else {
        setError("Unexpected error. Try again later.");
      }
    }
  };

  return (
    <div className="flex justify-center items-center min-h-screen bg-gray-100">
      <form
        onSubmit={handleLogin}
        className="bg-white shadow-lg rounded-2xl p-8 w-full max-w-md"
      >
          <div className="flex flex-col items-center justify-center mb-6">
          <div className="flex items-center gap-3 mb-2">
            <img src="/DoMS LOGO NITT.jpg" alt="Dept Logo" className="h-25 w-25" />
            <img src="/NITT LOGO.png" alt="NITT Logo" className="h-15 w-15" />
          </div>
          <h1 className="text-2xl font-bold text-center">NITT DoMS BATCH 47</h1>
        </div>

        <h1 className="text-2xl font-bold mb-6 text-center text-gray-700">
          Portal Login
        </h1>
        

        {error && <p className="text-red-600 text-center text-sm mb-3">{error}</p>}
        {resetMsg && (
          <p className="text-green-600 text-center text-sm mb-3">{resetMsg}</p>
        )}

        <div className="mb-4">
          <label className="block text-gray-600 mb-2">Roll Number</label>
          <input
            type="text"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="Enter your Roll Number"
            className="border rounded-lg w-full px-3 py-2 focus:outline-none focus:ring focus:border-blue-400"
            required
          />
        </div>

        <div className="mb-6">
          <label className="block text-gray-600 mb-2">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your Password"
            className="border rounded-lg w-full px-3 py-2 focus:outline-none focus:ring focus:border-blue-400"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className={`w-full text-white font-semibold py-2 px-4 rounded-lg transition ${
            loading ? "bg-gray-400" : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {loading ? "Logging in..." : "Login"}
        </button>

        <div className="text-center mt-4">
          <button
            type="button"
            onClick={handleForgotPassword}
            className="text-blue-600 text-sm hover:underline"
          >
            Forgot Password?
          </button>
        </div>
         <p className="text-center text-gray-400 text-sm mt-4">
          Managed by Makkata bois.
        </p>
      </form>
    </div>
  );
}
