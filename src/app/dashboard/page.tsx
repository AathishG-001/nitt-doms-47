/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  getDocs,
  query,
  orderBy,
  limit,
  doc,
  getDoc,
  Timestamp,
} from "firebase/firestore";
import { auth, db } from "@/firebase";
import {
  BookOpen,
  ClipboardList,
  MessageSquare,
  LogOut,
  Megaphone,
  Settings,
  Calendar,
  FileText,
} from "lucide-react";
import { getMessaging } from "firebase/messaging";


type Announcement = {
  id: string;
  title: string;
  description: string;
  dateStr: string;
  rawDate?: Timestamp | string | number | null;
};

export default function DashboardPage() {
  const router = useRouter();
const [notificationAllowed, setNotificationAllowed] = useState<boolean | null>(null);

  const [loading, setLoading] = useState(true);
  const [studentName, setStudentName] = useState("Student");
  const [studentRoll, setStudentRoll] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [assignments, setAssignments] = useState<Announcement[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [birthdayNames, setBirthdayNames] = useState<string[]>([]);
  const CACHE_EXPIRY_MS = 2 * 60 * 1000;

  const formatDate = (val: unknown): string => {
    try {
      if (val instanceof Timestamp)
        return val.toDate().toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
      const d = new Date(val as string);
      return isNaN(d.getTime())
        ? "No date"
        : d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
    } catch {
      return "No date";
    }
  };

  const isBirthdayToday = (val: unknown): boolean => {
    try {
      let d: Date | null = null;
      if (val instanceof Timestamp) d = val.toDate();
      else if (typeof val === "string") {
        const parts = val.split("-");
        if (parts.length === 3) {
          const [dd, mm, yyyy] = parts;
          d = new Date(`${yyyy}-${mm}-${dd}`);
        }
      }
      if (!d) return false;
      const now = new Date();
      return d.getDate() === now.getDate() && d.getMonth() === now.getMonth();
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        router.push("/login");
        return;
      }
      const email = u.email ?? "";
      const roll = email.split("@")[0] ?? null;
      setStudentRoll(roll);

      if (roll) {
        const snap = await getDoc(doc(db, "students", roll));
        if (snap.exists()) {
          const data = snap.data();
          setStudentName(data?.name || u.displayName || "Student");
          setIsAdmin(data?.isAdmin || data?.role === "admin");
        }
      }
      setLoading(false);
      if ("Notification" in window) {
  setNotificationAllowed(Notification.permission === "granted");
} else {
  setNotificationAllowed(true); // fallback for unsupported browsers
}

    });
    return () => unsub();
  }, [router]);

  useEffect(() => {
    const fetchData = async () => {
      const cached = localStorage.getItem("dashboardCache");
      if (cached) {
        const { time, data } = JSON.parse(cached);
        if (Date.now() - time < CACHE_EXPIRY_MS) {
          setAssignments(data.assignments);
          setAnnouncements(data.announcements);
          setBirthdayNames(data.birthdays);
          return;
        }
      }

      const now = new Date();

      const asgSnap = await getDocs(
        query(collection(db, "assignments"), orderBy("dueDate", "asc"), limit(10))
      );
      const asgList = asgSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title,
            description: data.description,
            rawDate: data.dueDate,
            dateStr: formatDate(data.dueDate),
          };
        })
        .filter((a) => {
          const date =
            a.rawDate instanceof Timestamp
              ? a.rawDate.toDate()
              : new Date(a.rawDate as string);
          return date >= now;
        })
        .slice(0, 3);

      const annSnap = await getDocs(
        query(collection(db, "general-announcements"), orderBy("eventDate", "asc"), limit(10))
      );
      const annList = annSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title,
            description: data.description,
            rawDate: data.eventDate,
            dateStr: formatDate(data.eventDate),
          };
        })
        .filter((a) => {
          const date =
            a.rawDate instanceof Timestamp
              ? a.rawDate.toDate()
              : new Date(a.rawDate as string);
          return date >= now;
        })
        .slice(0, 3);

      const stuSnap = await getDocs(collection(db, "students"));
      const bdays: string[] = [];
      stuSnap.forEach((s) => {
        const data = s.data();
        if (data?.dob && isBirthdayToday(data.dob)) bdays.push(data.name || s.id);
      });

      setAssignments(asgList);
      setAnnouncements(annList);
      setBirthdayNames(bdays);

      localStorage.setItem(
        "dashboardCache",
        JSON.stringify({
          time: Date.now(),
          data: { assignments: asgList, announcements: annList, birthdays: bdays },
        })
      );
    };

    fetchData();
  }, [CACHE_EXPIRY_MS]);

  const handleLogout = async () => {
    await signOut(auth);
    router.push("/login");
  };

  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#e8ecec]">
        <p className="text-gray-600 text-lg">Loading dashboard...</p>
      </div>
      
    );
if (notificationAllowed === false) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#e8ecec]">
      <div className="bg-white p-6 rounded-xl shadow-md max-w-md text-center space-y-4">
        <h2 className="text-lg font-bold text-gray-800">
          Notifications Required
        </h2>
        <p className="text-sm text-gray-600">
          This portal requires notifications to keep you informed about
          assignments, polls, and announcements.
        </p>

        <button
          onClick={async () => {
            const permission = await Notification.requestPermission();
            if (permission === "granted") {
              setNotificationAllowed(true);
            }
          }}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md"
        >
          Enable Notifications
        </button>

        <p className="text-xs text-gray-500">
          You cannot continue without enabling notifications.
        </p>
      </div>
    </div>
  );
}

  return (
    <div className="min-h-screen flex flex-col bg-[#e8ecec] text-gray-900">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-6 py-1 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/DoMS LOGO NITT.jpg" alt="Dept Logo" className="h-18 w-18" />
            <img src="/NITT LOGO.png" alt="NITT Logo" className="h-10 w-10" />
            <h1 className="text-lg font-bold">NITT DoMS BATCH 47 Portal</h1>
          </div>
          <div className="flex items-center gap-3">
            {studentRoll && (
              <button
                onClick={() => router.push("/profile")}
                className="bg-white border rounded-full px-3 py-1 text-sm shadow-sm"
              >
                {studentRoll}
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => router.push("/admin")}
                className="bg-indigo-600 text-white px-3 py-1 rounded-md text-sm"
              >
                Admin
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded-md"
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-6 flex flex-col space-y-6">
        {/* Welcome */}
        <h2 className="text-2xl font-extrabold">Welcome {studentName}</h2>

        {/* Birthday Marquee */}
        {birthdayNames.length > 0 && (
          <div className="overflow-hidden bg-gradient-to-r from-yellow-100 via-orange-300 to-red-300 text-black rounded-lg py-2 shadow-md">
            <div className="animate-marquee whitespace-nowrap font-medium text-center">
              🎉 Happy Birthday {birthdayNames.join(", ")} 🎂
            </div>
            <style>{`
              @keyframes marquee {
                0% { transform: translateX(100%); }
                100% { transform: translateX(-100%); }
              }
              .animate-marquee {
                display: inline-block;
                animation: marquee 14s linear infinite;
              }
            `}</style>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left - Cards */}
          <div className="col-span-1 flex flex-col space-y-4">
            {[
              { title: "Schedule", desc: "Weekly timetable & sessions", icon: Calendar, color: "from-red-500 to-pink-500", path: "/schedule" },
              { title: "Assignments", desc: "View and submit assignments", icon: BookOpen, color: "from-blue-500 to-cyan-400", path: "/assignments" },
              { title: "Announcements", desc: "Events & updates", icon: Megaphone, color: "from-pink-500 to-rose-400", path: "/general-announcements" },
              { title: "Materials", desc: "View PPTs, PDFs, & links", icon: FileText, color: "bg-black text-white", path: "/materials" },
              { title: "Student Voice", desc: "Participate in polls", icon: ClipboardList, color: "from-green-500 to-emerald-400", path: "/students-voice" },
              { title: "Reach Out", desc: "Submit feedback", icon: MessageSquare, color: "from-orange-500 to-yellow-400", path: "/feedback" },
              { title: "Profile", desc: "Manage your details", icon: Settings, color: "bg-white text-gray-900", path: "/profile" },
            ].map(({ title, desc, icon: Icon, color, path }) => (
              <button
                key={title}
                onClick={() => router.push(path)}
                className={`h-24 w-full flex flex-col justify-center items-center rounded-2xl shadow-md hover:shadow-lg transition ${
                  color.startsWith("bg")
                    ? color
                    : `bg-gradient-to-r ${color} text-white`
                }`}
              >
                <Icon className="mb-1" />
                <div className="font-semibold text-sm">{title}</div>
                <div className="text-xs opacity-90">{desc}</div>
              </button>
            ))}
          </div>

          {/* Right - Schedule, Assignments, Announcements */}
          <div className="col-span-1 lg:col-span-3 flex flex-col space-y-6">
            {/* Schedule */}
            <section className="bg-white rounded-2xl p-4 shadow-md">
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2">
                <Calendar className="text-red-500" /> Weekly Schedule
              </h2>
              <iframe
                title="Class Schedule"
                src="https://docs.google.com/spreadsheets/d/e/2PACX-1vSg7tXoDK1ij32LkKLHvK3MZduhZZ_IoufWdYYUWtU_FvUDBApgZVNfCsJXr6AUd3Ckd4oH90wskfoy/pubhtml?gid=998085071&range=A2:K7&widget=true&headers=false"
                width="50%%"
                height="250"
                className="border rounded-lg w-full"
              />
            </section>

            {/* Assignments */}
            <section className="bg-gradient-to-r from-blue-50 to-cyan-50 rounded-2xl p-5 shadow-md">
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2">
                <BookOpen className="text-blue-500" /> Upcoming Assignments
              </h2>
              {assignments.length === 0 ? (
                <p className="text-gray-500 text-sm">No upcoming assignments.</p>
              ) : (
                <div className="grid gap-3">
                  {assignments.map((a) => (
                    <div key={a.id} className="p-3 bg-white border rounded-lg shadow-sm hover:shadow-md transition">
                      <div className="font-semibold text-gray-800">{a.title}</div>
                      <div className="text-sm text-gray-600">{a.description}</div>
                      <div className="text-xs text-gray-500 mt-1">{a.dateStr}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Announcements */}
            <section className="bg-gradient-to-r from-pink-50 to-rose-50 rounded-2xl p-5 shadow-md">
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2">
                <Megaphone className="text-pink-500" /> General Announcements
              </h2>
              {announcements.length === 0 ? (
                <p className="text-gray-500 text-sm">No announcements right now.</p>
              ) : (
                <div className="grid gap-3">
                  {announcements.map((a) => (
                    <div key={a.id} className="p-3 bg-white border rounded-lg shadow-sm hover:shadow-md transition">
                      <div className="font-semibold text-gray-800">{a.title}</div>
                      <div className="text-sm text-gray-600">{a.description}</div>
                      <div className="text-xs text-gray-500 mt-1">{a.dateStr}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="bg-white text-gray-600 text-center py-4 border-t shadow-inner text-xs sm:text-sm">
        Contact Admin for any issues.
        <div>Developed for NITT DoMS Batch 47</div>
         © 2025 Makkata Bois. All rights reserved. 
      </footer>
    </div>
  );
}
