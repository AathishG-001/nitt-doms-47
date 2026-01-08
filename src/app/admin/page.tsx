// src/app/admin/page.tsx
"use client";
import Link from "next/link";

export default function AdminHome() {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-gray-800">Welcome, Admin 👋</h1>
      <p className="text-gray-600">
        Use the options below to manage assignments, announcements, and other
        updates for students. All admin actions are synced with Firebase.
      </p>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Assignments Management */}
        <div className="bg-white rounded-2xl shadow p-6 hover:shadow-lg transition">
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            📝 Manage Assignments
          </h2>
          <p className="text-gray-600 mb-4">
            Create, edit, and publish assignment-related announcements with due
            dates, submission links, and rules for students.
          </p>
          <Link
            href="/admin/assignments"
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
          >
            Go to Assignments
          </Link>
        </div>

        {/* General Announcements */}
        <div className="bg-white rounded-2xl shadow p-6 hover:shadow-lg transition">
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            📢 General Announcements
          </h2>
          <p className="text-gray-600 mb-4">
            Post details about guest lectures, events, holidays, or any general
            updates for students. Add “happening in” or specific dates.
          </p>
          <Link
            href="/admin/general-announcements"
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg"
          >
            Go to Announcements
          </Link>
        </div>
      </div>

      {/* Materials Management */}
        <div className="bg-white rounded-2xl shadow p-6 hover:shadow-lg transition">
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
             Manage Materials
          </h2>
          <p className="text-gray-600 mb-4">
            Create, edit, and publish materials with download options for students.
          </p>
          <Link
            href="/admin/materials"
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg"
          >
            Go to Materials
          </Link>
        </div>

      <div className="mt-10 text-gray-500 text-sm">
        ⚙️ More features coming soon — admin authentication, editing, and
        dashboard analytics.
      </div>
    </div>
  );
}
