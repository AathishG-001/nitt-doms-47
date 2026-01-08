"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  Timestamp,
  query,
  getDoc,
} from "firebase/firestore";
import { auth, db } from "@/firebase";
import { ChevronUp, BarChart2, X } from "lucide-react";
import * as XLSX from "xlsx-js-style";
import "xlsx/dist/xlsx.full.min.js";
import { getDocs } from "firebase/firestore";


// ---------------------------------------
// TYPES
// ---------------------------------------

interface AnnouncementDoc {
  id: string;
  title: string;
  description?: string;
  rules?: string;
  eventDate?: Timestamp | null;
  createdAt?: Timestamp | null;
  viewLink?: Record<string, string>;
  enableCountdown?: boolean;
  isActive?: boolean;
  rsvpEnabled?: boolean;
  rsvpList?: unknown;
  withdrawList?: unknown;
  rsvpClosed?: boolean;
}

interface UserDoc {
  role?: string;
}

// ---------------------------------------
// COMPONENT
// ---------------------------------------

export default function GeneralAnnouncementsPage() {
  const router = useRouter();

  // Basic states
  const [rollNumber, setRollNumber] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [announcements, setAnnouncements] = useState<AnnouncementDoc[]>([]);
  const [loading, setLoading] = useState(true);

  // Page mode
  const [mode, setMode] = useState<"upcoming" | "past">("upcoming");

  // Past filter
  const [pastFilter, setPastFilter] = useState<"7d" | "30d" | "range" | "all">("7d");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");

  // For RSVP actions
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAnnouncement, setModalAnnouncement] = useState<AnnouncementDoc | null>(null);

  // Back to top
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Tick for countdown
  const [, setTick] = useState(0);

  // ---------------------------------------
  // AUTH + ADMIN CHECK
  // ---------------------------------------
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        router.push("/login");
        return;
      }

      const email = u.email ?? "";
      const roll = email.split("@")[0];
      setRollNumber(roll);

      try {
        const userRef = doc(db, "students", roll);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserDoc;
          setIsAdmin(data.role === "admin");
        }
      } catch {
        setIsAdmin(false);
      }
    });

    return () => unsub();
  }, [router]);

  // ---------------------------------------
  // SHOW BACK TO TOP
  // ---------------------------------------
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 300);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ---------------------------------------
  // FIRESTORE LISTENER
  // ---------------------------------------
  useEffect(() => {
    const q = query(collection(db, "general-announcements"));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const raw = d.data() as {
          title?: string;
          description?: string;
          rules?: string;
          eventDate?: Timestamp | null;
          createdAt?: Timestamp | null;
          viewLink?: Record<string, string>;
          enableCountdown?: boolean;
          isActive?: boolean;
          rsvpEnabled?: boolean;
          rsvpList?: unknown;
          withdrawList?: unknown;
          rsvpClosed?: boolean;
        };

        return {
          id: d.id,
          title: raw.title ?? "Untitled",
          description: raw.description ?? "",
          rules: raw.rules ?? "",
          eventDate: raw.eventDate instanceof Timestamp ? raw.eventDate : null,
          createdAt: raw.createdAt instanceof Timestamp ? raw.createdAt : null,
          viewLink: raw.viewLink ?? {},
          enableCountdown: Boolean(raw.enableCountdown),
          isActive: raw.isActive !== false,
          rsvpEnabled: Boolean(raw.rsvpEnabled),
          rsvpList: raw.rsvpList ?? {},
          withdrawList: raw.withdrawList ?? {},
          rsvpClosed: raw.rsvpClosed ?? false,
        } satisfies AnnouncementDoc;
      });

      setAnnouncements(list);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // ---------------------------------------
  // COUNTDOWN TICK
  // ---------------------------------------
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);
  // ---------------------------------------
  // COUNTDOWN FORMATTING
  // ---------------------------------------
  const formatRemaining = (eventDate?: Timestamp | null) => {
    if (!eventDate) return { text: "", ms: Infinity };

    const ms = eventDate.toDate().getTime() - Date.now();
    if (ms <= 0) return { text: "Event Passed", ms };

    const days = Math.floor(ms / 86400000);
    if (days >= 1) return { text: `Happening in ${days}d`, ms };

    const h = String(Math.floor((ms / 3600000) % 24)).padStart(2, "0");
    const m = String(Math.floor((ms / 60000) % 60)).padStart(2, "0");
    const s = String(Math.floor((ms / 1000) % 60)).padStart(2, "0");

    return { text: `Happening in ${h}:${m}:${s}`, ms };
  };

  // ---------------------------------------
  // NORMALIZE RSVP LIST
  // (Backward compatible: string[] → map)
  // ---------------------------------------
  const normalizeRsvpList = (
    list: unknown
  ): Record<string, { time: string | null }> => {
    if (!list) return {};

    if (Array.isArray(list)) {
      const converted: Record<string, { time: string | null }> = {};
      list.forEach((roll) => {
        if (typeof roll === "string") {
          converted[roll] = { time: null };
        }
      });
      return converted;
    }

    if (typeof list === "object" && list !== null) {
      const obj = list as Record<string, { time?: string | null }>;
      const fixed: Record<string, { time: string | null }> = {};

      Object.entries(obj).forEach(([roll, val]) => {
        fixed[roll] = {
          time: val.time ?? null,
        };
      });

      return fixed;
    }

    return {};
  };

  // ---------------------------------------
  // NORMALIZE WITHDRAW LIST
  // ---------------------------------------
  const normalizeWithdrawList = (
    list: unknown
  ): Record<string, { time: string | null }> => {
    if (!list) return {};

    if (typeof list === "object" && list !== null) {
      const obj = list as Record<string, { time?: string | null }>;
      const fixed: Record<string, { time: string | null }> = {};

      Object.entries(obj).forEach(([roll, val]) => {
        fixed[roll] = {
          time: val.time ?? null,
        };
      });

      return fixed;
    }

    return {};
  };

  // ---------------------------------------
  // AUTO CLOSE RSVP 2 HOURS BEFORE EVENT
  // ---------------------------------------
  const autoCloseRsvpIfNeeded = async (a: AnnouncementDoc) => {
    if (!a.rsvpEnabled || !a.eventDate || a.rsvpClosed) return;

    const eventMs = a.eventDate.toDate().getTime();
    const diff = eventMs - Date.now();

    if (diff <= 2 * 60 * 60 * 1000) {
      const ref = doc(db, "general-announcements", a.id);
      await updateDoc(ref, { rsvpClosed: true });
    }
  };

  // ---------------------------------------
  // HANDLE RSVP TOGGLE
  // ---------------------------------------
  const toggleRsvp = async (a: AnnouncementDoc) => {
    if (!rollNumber) return;
    setBusyIds((b) => ({ ...b, [a.id]: true }));

    try {
      await autoCloseRsvpIfNeeded(a);
      if (a.rsvpClosed) return;

      const ref = doc(db, "general-announcements", a.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;

      const data = snap.data() as Record<string, unknown>;
      const rsvpList = normalizeRsvpList(data.rsvpList);

      const already = Object.keys(rsvpList).includes(rollNumber);

      const updates: Record<string, unknown> = {};

      if (already) {
        // MOVE TO WITHDRAW LIST
        const withdrawList = normalizeWithdrawList(data.withdrawList);
        withdrawList[rollNumber] = { time: new Date().toISOString() };

        delete rsvpList[rollNumber];

        updates.rsvpList = rsvpList;
        updates.withdrawList = withdrawList;
      } else {
        // MOVE TO RSVP LIST
        const withdrawList = normalizeWithdrawList(data.withdrawList);
        delete withdrawList[rollNumber];

        rsvpList[rollNumber] = { time: new Date().toISOString() };

        updates.rsvpList = rsvpList;
        updates.withdrawList = withdrawList;
      }

      await updateDoc(ref, updates);
    } finally {
      setBusyIds((b) => ({ ...b, [a.id]: false }));
    }
  };

  // ---------------------------------------
  // OPEN ANALYTICS MODAL
  // ---------------------------------------
  const openAnalytics = (a: AnnouncementDoc) => {
    setModalAnnouncement(a);
    setModalOpen(true);
  };

  const closeAnalytics = () => {
    setModalOpen(false);
    setModalAnnouncement(null);
  };

  
  // ---------------------------------------
  // MOVE TO PAST / UPCOMING
  // ---------------------------------------
  const toggleActive = async (a: AnnouncementDoc) => {
    if (!isAdmin) return;
    const ref = doc(db, "general-announcements", a.id);
    await updateDoc(ref, { isActive: !a.isActive });
  };

  // ---------------------------------------
  // FILTER ANNOUNCEMENTS
  // ---------------------------------------
  const filtered = useMemo(() => {
    const now = Date.now();

    const activeList = announcements.filter((a) => a.isActive);
    const pastList = announcements.filter((a) => !a.isActive);

    if (mode === "upcoming") {
      // Show all active (including ones without eventDate)
      const withDate = activeList.filter((a) => a.eventDate);
      const noDate = activeList.filter((a) => !a.eventDate);

      withDate.sort(
        (a, b) =>
          (a.eventDate?.toDate().getTime() ?? 0) -
          (b.eventDate?.toDate().getTime() ?? 0)
      );

      return [...noDate, ...withDate];
    }

    // Mode === "past"
    let result = pastList;

    if (pastFilter === "all") {
  const sorted = announcements
    .filter(a => !a.isActive)   // only past items by design
    .sort((a, b) =>
      (b.eventDate?.toDate().getTime() ?? 0) -
      (a.eventDate?.toDate().getTime() ?? 0)
    );

  return sorted;
}


    if (pastFilter === "7d") {
      const cutoff = now - 7 * 24 * 60 * 60 * 1000;
      result = result.filter(
        (a) => (a.eventDate?.toDate().getTime() ?? 0) >= cutoff
      );
    } else if (pastFilter === "30d") {
      const cutoff = now - 30 * 24 * 60 * 60 * 1000;
      result = result.filter(
        (a) => (a.eventDate?.toDate().getTime() ?? 0) >= cutoff
      );
    } else if (pastFilter === "range" && rangeStart && rangeEnd) {
      const start = new Date(rangeStart).getTime();
      const end = new Date(rangeEnd).getTime();
      result = result.filter((a) => {
        const t = a.eventDate?.toDate().getTime() ?? 0;
        return t >= start && t <= end;
      });
    }

    return result.sort(
      (a, b) =>
        (b.eventDate?.toDate().getTime() ?? 0) -
        (a.eventDate?.toDate().getTime() ?? 0)
    );
  }, [announcements, mode, pastFilter, rangeStart, rangeEnd]);
  // ---------------------------------------
// ---------------------------------------
// --------------------------------------
// EXCEL EXPORT (FINAL, CLEAN, FULL)
// --------------------------------------

type RSVPMap = Record<string, { time: string | null }>;

interface ExcelRow {
  SNo: number;
  Roll: string;
  Name: string;
  Time: string;
}

const exportExcel = async (a: AnnouncementDoc) => {
  if (!a) return;

  // -----------------------------
  // 1. EVENT DETAILS
  // -----------------------------
  const safeTitle = (a.title || "Event")
    .replace(/[/\\?%*:|"<>]/g, "")
    .trim();

  const eventDateStr = a.eventDate
    ? a.eventDate.toDate().toLocaleString()
    : "No date";

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");

  const fileName = `${safeTitle}_Batch-47_${dd}.${mm}.${yyyy}_${hh}-${min}.xlsx`;
  const generatedStr = now.toLocaleString();

  // -----------------------------
  // 2. NORMALIZE LISTS
  // -----------------------------
  const rsvpList: RSVPMap = normalizeRsvpList(a.rsvpList);
  const withdrawList: RSVPMap = normalizeWithdrawList(a.withdrawList);

  // -----------------------------
  // 3. FETCH STUDENT NAMES
  // -----------------------------
  const studentSnap = await getDocs(collection(db, "students"));
  const students: Record<string, { name: string }> = {};

  studentSnap.forEach((docu) => {
    const dat = docu.data() as { name?: string };
    students[docu.id] = { name: dat.name ?? "Unknown" };
  });

  // -----------------------------
  // 4. BUILD SHEET ROWS
  // -----------------------------
  const attendeesRows: ExcelRow[] = Object.entries(rsvpList).map(
    ([roll, obj], index) => ({
      SNo: index + 1,
      Roll: roll,
      Name: students[roll]?.name ?? "Unknown",
      Time: obj.time ? new Date(obj.time).toLocaleString() : "-",
    })
  );

  const withdrawnRows: ExcelRow[] = Object.entries(withdrawList).map(
    ([roll, obj], index) => ({
      SNo: index + 1,
      Roll: roll,
      Name: students[roll]?.name ?? "Unknown",
      Time: obj.time ? new Date(obj.time).toLocaleString() : "-",
    })
  );

  const rsvpSet = new Set(Object.keys(rsvpList));
  const withdrawSet = new Set(Object.keys(withdrawList));

  const allRolls = Object.keys(students);

  const notRespondedRows: ExcelRow[] = allRolls
    .filter((roll) => !rsvpSet.has(roll) && !withdrawSet.has(roll))
    .map((roll, index) => ({
      SNo: index + 1,
      Roll: roll,
      Name: students[roll]?.name ?? "Unknown",
      Time: "-",
    }));

  // -----------------------------
  // 5. STYLED SHEET GENERATOR
  // -----------------------------
  const createSheet = (rows: ExcelRow[]): XLSX.WorkSheet => {
  // --------------------------
  //  AOA STRUCTURE
  // --------------------------
  const aoa: (string | number)[][] = [];

  // Merged headings (A1:D1, A2:D2, A3:D3)
  aoa.push([`${safeTitle}`, "", "", ""]);
  aoa.push([`Event Date: ${eventDateStr}`, "", "", ""]);
  aoa.push([`Report as on: ${generatedStr}`, "", "", ""]);
  aoa.push(["", "", "", ""]); // spacing row

  // Table header (Row 5)
  aoa.push(["S. No", "Roll Number", "Student Name", "Timestamp"]);

  // Table rows
  rows.forEach((r) => {
    aoa.push([r.SNo, r.Roll, r.Name, r.Time]);
  });

  // Convert to sheet
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // --------------------------
  // MERGE THE TOP HEADER ROWS
  // --------------------------
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, // A1:D1
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }, // A2:D2
    { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } }, // A3:D3
  ];

  // --------------------------
  // STYLING
  // --------------------------
  const range = XLSX.utils.decode_range(ws["!ref"] as string);

  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellRef];
      if (!cell) continue;

      cell.s = cell.s || {};

      // TOP HEADER BLOCK (Rows 0–2)
      if (R >= 0 && R <= 2) {
        cell.s.font = { bold: true, name: "Times New Roman", sz: 14 };
        cell.s.alignment = { horizontal: "center" };
        continue;
      }

      // TABLE HEADER (Row 4)
      if (R === 4) {
        cell.s.font = { bold: true, name: "Times New Roman", sz: 12 };
        cell.s.alignment = { horizontal: "center" };
        cell.s.border = {
          top: { style: "thin", color: { rgb: "000000" } },
          bottom: { style: "thin", color: { rgb: "000000" } },
          left: { style: "thin", color: { rgb: "000000" } },
          right: { style: "thin", color: { rgb: "000000" } },
        };
        continue;
      }

      // DATA ROWS (Row 5+)
      if (R > 4) {
        cell.s.font = { bold: false, name: "Times New Roman", sz: 12 };
        cell.s.border = {
          top: { style: "thin", color: { rgb: "000000" } },
          bottom: { style: "thin", color: { rgb: "000000" } },
          left: { style: "thin", color: { rgb: "000000" } },
          right: { style: "thin", color: { rgb: "000000" } },
        };

        // Center-align S.No and Roll Number
        if (C === 0 || C === 1) {
          cell.s.alignment = { horizontal: "center" };
        }
      }
    }
  }

  // --------------------------
  // AUTOFIT COLUMN WIDTHS
  // --------------------------
  ws["!cols"] = [
    { wch: 8 },  // S.No
    { wch: 14 }, // Roll Number
    { wch: 30 }, // Student Name
    { wch: 24 }, // Time
  ];

  return ws;
};



  // -----------------------------
  // 6. CREATE WORKBOOK
  // -----------------------------
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, createSheet(attendeesRows), "Attendees");
  XLSX.utils.book_append_sheet(wb, createSheet(withdrawnRows), "Withdrawn");
  XLSX.utils.book_append_sheet(
    wb,
    createSheet(notRespondedRows),
    "Not Responded"
  );

  XLSX.writeFile(wb, fileName);
};


  // ---------------------------------------
  // LOADING SCREEN
  // ---------------------------------------
  if (loading) {
  return (
    <div className="min-h-screen bg-[#e8ecec] p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-white p-6 rounded-2xl shadow animate-pulse"
          >
            <div className="h-5 w-1/2 bg-gray-300 rounded mb-4" />
            <div className="h-4 w-full bg-gray-200 rounded mb-2" />
            <div className="h-4 w-3/4 bg-gray-200 rounded mb-2" />
            <div className="h-4 w-2/3 bg-gray-200 rounded mb-4" />

            <div className="h-3 w-1/4 bg-gray-300 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}



  // ---------------------------------------
  // MAIN UI
  // ---------------------------------------
  return (
    <div className="min-h-screen bg-[#e8ecec] text-gray-900 pb-24">

      {/* ---------------- TOPBAR ---------------- */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between px-6 py-4">

          <h1 className="font-bold text-lg truncate">General Announcements</h1>

          <div className="flex items-center gap-3 ml-auto">

            <div className="flex border rounded-md overflow-hidden">
              <button
                onClick={() => setMode("upcoming")}
                className={`px-3 py-1 ${
                  mode === "upcoming"
                    ? "bg-violet-600 text-white"
                    : "text-gray-700"
                }`}
              >
                Upcoming
              </button>

              <button
                onClick={() => setMode("past")}
                className={`px-3 py-1 ${
                  mode === "past"
                    ? "bg-violet-600 text-white"
                    : "text-gray-700"
                }`}
              >
                Past
              </button>
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="px-3 py-1 border rounded-md bg-white text-gray-700"
            >
              Back
            </button>

          </div>
        </div>
      </header>

      {/* ---------------- FILTER (PAST ONLY) ---------------- */}
      {mode === "past" && (
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">

            <label className="text-sm font-medium">Show:</label>

            <select
              value={pastFilter}
              onChange={(e) =>
                setPastFilter(
                  e.target.value as "7d" | "30d" | "range" | "all"
                )
              }
              className="border rounded-md px-3 py-2"
              title="Select filter"
            >
              <option value="7d">Past 7 days</option>
              <option value="30d">Past 30 days</option>
              <option value="range">Custom range</option>
              <option value="all">Show All</option>
            </select>

            {pastFilter === "range" && (
              <>
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="border rounded-md px-3 py-2"
                  title="Start date"
                />

                <span className="text-gray-600">to</span>

                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="border rounded-md px-3 py-2"
                  title="End date"
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------------- CARDS ---------------- */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        {filtered.length === 0 ? (
          <div className="bg-white p-6 rounded-xl shadow text-center text-gray-600">
            No announcements found.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filtered.map((a) => {
              const remaining = formatRemaining(a.eventDate);
              const inLastHour = remaining.ms > 0 && remaining.ms <= 3600000;
              const countdownColor = inLastHour
                ? "bg-gradient-to-r from-red-600 to-red-400 text-white"
                : "bg-violet-100 text-violet-800";

              const rsvpList = normalizeRsvpList(a.rsvpList);
              const userHasRsvped = rollNumber
                ? Object.keys(rsvpList).includes(rollNumber)
                : false;

              const rsvpDisabled =
                a.rsvpClosed ||
                busyIds[a.id] ||
                (a.eventDate &&
                  a.eventDate.toDate().getTime() - Date.now() <=
                    2 * 60 * 60 * 1000);

              return (
                <div
                  key={a.id}
                  className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm hover:shadow-xl hover:border-gray-300 transition-all duration-200 space-y-4"
                >
                  {/* ------- ADMIN BUTTON: MOVE TO PAST/UPCOMING ------- */}
                  {isAdmin && (
                    <div className="flex justify-end mb-2">
                      <button
                        onClick={() => toggleActive(a)}
                        className="text-xs px-2 py-1 rounded-md bg-gray-200 hover:bg-gray-300"
                      >
                        {a.isActive ? "Move to Past" : "Move to Upcoming"}
                      </button>
                    </div>
                  )}

                  {/* ------- TITLE + DATE ------- */}
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start">
                    <h2 className="font-semibold text-lg">{a.title}</h2>



                    {a.eventDate && (
  <div className="text-sm text-gray-600 sm:text-right mt-2 sm:mt-0">
    <span className="font-medium">Event Date: </span>
    {a.eventDate.toDate().toLocaleString()}
  </div>
)}

                  </div>

                  {/* ------- DESCRIPTION ------- */}
                  {a.description && (
                    <p className="mt-2 text-sm text-gray-700">{a.description}</p>
                  )}

                  {/* ------- RULES BOX ------- */}
                  <div className="mt-4 p-4 rounded-lg bg-indigo-50 border-l-4 border-indigo-200">
                    <p className="font-semibold mb-1">Rules</p>
                    <p className="text-sm whitespace-pre-wrap text-gray-700">
                      {a.rules || "No rules provided."}
                    </p>
                  </div>

                  {/* ------- COUNTDOWN ------- */}
                  {a.enableCountdown && a.eventDate && (
  <div className={`mt-4 inline-block px-3 py-2 rounded-md font-medium ${countdownColor}`}>
    {remaining.text}
  </div>
)}


                  {/* ------- LINKS + RSVP BUTTON ------- */}
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {a.viewLink &&
                      Object.entries(a.viewLink).map(([label, url]) => (
                        <button
    key={label}
    onClick={() => window.open(url, "_blank")}
    className="bg-gray-900 text-white px-3 py-2 rounded-md shadow-sm hover:shadow-md hover:bg-black transition-all duration-150 text-sm"
>
    {label}
</button>

                      ))}

                    {a.rsvpEnabled && !a.rsvpClosed && (
  <button
    onClick={() => toggleRsvp(a)}
    disabled={!!rsvpDisabled}
    className={`px-3 py-2 rounded-md text-white text-sm shadow-sm hover:shadow-md transition-all duration-150 ${
      rsvpDisabled
        ? "bg-gray-400"
        : userHasRsvped
        ? "bg-red-600 hover:bg-red-700"
        : "bg-green-600 hover:bg-green-700"
    }`}
  >
    {userHasRsvped ? "Withdraw" : "RSVP"}
  </button>
)}

                  </div>

                  {/* ------- ADMIN ANALYTICS BUTTON ------- */}
                  {isAdmin && a.rsvpEnabled && (
  <div className="flex justify-end mt-4">
    <button
      onClick={() => openAnalytics(a)}
      aria-label="Open RSVP analytics"
      title="Open RSVP analytics"
      className="bg-violet-600 text-white p-2 rounded-full shadow hover:bg-violet-700"
    >
      <BarChart2 size={18} />
    </button>
  </div>
)}


                  {/* ------- CREATED AT ------- */}
                  <p className="text-xs text-gray-500 mt-3">
                    Created:{" "}
                    {a.createdAt
                      ? a.createdAt.toDate().toLocaleString()
                      : "Unknown"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </main>
      {/* ---------------- ANALYTICS MODAL (ADMIN ONLY) ---------------- */}
      {modalOpen && modalAnnouncement && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-[1px] z-50 flex items-center justify-center px-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl p-6 relative">

            {/* Close */}
            <button
  onClick={closeAnalytics}
  aria-label="Close"
  title="Close"
  className="absolute right-3 top-3 text-gray-600 hover:text-black"
>
  <X size={20} />
</button>



            <h2 className="text-xl font-bold mb-4">RSVP Analytics</h2>

            {/* Announcement Title */}
            <p className="font-medium text-gray-800 mb-2">
              {modalAnnouncement.title}
            </p>

            {/* Event Date */}
            <p className="text-sm text-gray-600 mb-4">
              Event Date:{" "}
              {modalAnnouncement.eventDate
                ? modalAnnouncement.eventDate.toDate().toLocaleString()
                : "No date"}
            </p>

            {/* RSVP Status */}
            <p className="text-sm mb-4">
              RSVP Status:{" "}
              {modalAnnouncement.rsvpClosed ? (
                <span className="text-red-600 font-semibold">Closed</span>
              ) : (
                <span className="text-green-600 font-semibold">Open</span>
              )}
            </p>

            {/* Lists */}
            <div className="max-h-64 overflow-y-auto pr-1 space-y-4 border rounded-lg p-3 bg-gray-50">

              {/* RSVP LIST */}
              <div>
                <h3 className="font-semibold mb-2 border-b pb-1">RSVP List</h3>
                <div className="space-y-1">
                  {Object.entries(
                    normalizeRsvpList(modalAnnouncement.rsvpList)
                  ).map(([roll, obj]) => (
                    <div
                      key={roll}
                      className="flex justify-between text-sm bg-gray-50 px-3 py-2 rounded-lg"
                    >
                      <span>{roll}</span>
                      <span className="text-gray-500">
                        {obj.time ? new Date(obj.time).toLocaleString() : "-"}
                      </span>
                    </div>
                  ))}

                  {Object.keys(
                    normalizeRsvpList(modalAnnouncement.rsvpList)
                  ).length === 0 && (
                    <p className="text-gray-500 text-sm">No RSVPs yet.</p>
                  )}
                </div>
              </div>

              {/* WITHDRAW LIST */}
              <div>
                <h3 className="font-semibold mb-2 border-b pb-1">Withdraw List</h3>
                <div className="space-y-1">
                  {Object.entries(
                    normalizeWithdrawList(modalAnnouncement.withdrawList)
                  ).map(([roll, obj]) => (
                    <div
                      key={roll}
                      className="flex justify-between text-sm bg-gray-50 px-3 py-2 rounded-lg"
                    >
                      <span>{roll}</span>
                      <span className="text-gray-500">
                        {obj.time ? new Date(obj.time).toLocaleString() : "-"}
                      </span>
                    </div>
                  ))}

                  {Object.keys(
                    normalizeWithdrawList(modalAnnouncement.withdrawList)
                  ).length === 0 && (
                    <p className="text-gray-500 text-sm">
                      No withdraw entries.
                    </p>
                  )}
                </div>
                
              </div>
            </div>

            {/* Total counts */}
            <div className="mt-4 text-sm border-t pt-3">
              <p>
                Total RSVPs:{" "}
                <span className="font-semibold">
                  {
                    Object.keys(
                      normalizeRsvpList(modalAnnouncement.rsvpList)
                    ).length
                  }
                </span>
              </p>
              <p>
                Total Withdraw:{" "}
                <span className="font-semibold">
                  {
                    Object.keys(
                      normalizeWithdrawList(modalAnnouncement.withdrawList)
                    ).length
                  }
                </span>
              </p>
            </div>

            {/* Close RSVP button */}
            {isAdmin && (
  <button
    onClick={async () => {
      setBusyIds((b) => ({ ...b, adminAction: true }));

      const ref = doc(db, "general-announcements", modalAnnouncement.id);
      await updateDoc(ref, {
        rsvpClosed: !modalAnnouncement.rsvpClosed,
      });


      setBusyIds((b) => ({ ...b, adminAction: false }));

      setModalAnnouncement((prev) =>
        prev ? { ...prev, rsvpClosed: !prev.rsvpClosed } : prev
      );
    }}
    disabled={busyIds.adminAction}
    className={`mt-6 w-full py-2 rounded-md text-white ${
      busyIds.adminAction
        ? "bg-gray-400"
        : modalAnnouncement.rsvpClosed
        ? "bg-green-600 hover:bg-green-700"
        : "bg-red-600 hover:bg-red-700"
    }`}
  >
    {busyIds.adminAction
      ? "Processing..."
      : modalAnnouncement.rsvpClosed
      ? "Re-Enable RSVP"
      : "Close RSVP"}
  </button>
)}
{isAdmin && (
  <button
    onClick={() => exportExcel(modalAnnouncement)}
    className="mt-4 w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700"
  >
    Download Excel
  </button>
)}


            <button
              onClick={closeAnalytics}
              className="mt-3 w-full bg-gray-200 text-gray-700 py-2 rounded-md hover:bg-gray-300"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ---------------- BACK TO TOP BUTTON ---------------- */}
      {showBackToTop && mode === "past" && (
        <button
  onClick={() =>
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  aria-label="Back to top"
  title="Back to top"
  className="fixed right-6 bottom-24 bg-violet-600 text-white p-3 rounded-full shadow-lg hover:shadow-xl hover:bg-violet-700 transition-all duration-150"
>
  <ChevronUp size={18} />
</button>

      )}

      {/* ---------------- FOOTER ---------------- */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-inner py-4 text-center text-sm text-gray-600">
        © NITT DoMS — All rights reserved
      </footer>

    </div>
  );
}
