"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";

export default function StudentsVoicePage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#e8ecec] flex items-center justify-center px-4">
      <div className="w-full max-w-3xl">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl font-semibold text-gray-900">
            Students Voice
          </h1>
          <p className="text-gray-600 mt-2">
            Choose how you want to share your input
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Polls Card */}
          <Card
            onClick={() => router.push("/students-voice/polls")}
            className="cursor-pointer hover:shadow-lg transition-shadow"
          >
            <CardContent className="p-8 text-center">
              <h2 className="text-xl font-medium text-gray-900 mb-2">
                Polls
              </h2>
              <p className="text-gray-600 text-sm">
                Quick opinion based questions. One click. No friction.
              </p>
            </CardContent>
          </Card>

          {/* Feedback Forms Card */}
          <Card
            onClick={() => router.push("/students-voice/forms")}
            className="cursor-pointer hover:shadow-lg transition-shadow"
          >
            <CardContent className="p-8 text-center">
              <h2 className="text-xl font-medium text-gray-900 mb-2">
                Feedback Forms
              </h2>
              <p className="text-gray-600 text-sm">
                Detailed and structured feedback. Take your time.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
