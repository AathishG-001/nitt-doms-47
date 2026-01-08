"use client";

import * as React from "react";
import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/firebase";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  DocumentData,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import confetti from "canvas-confetti";

/* ============================================================
   INTERFACES
============================================================ */

interface ReferenceMap {
  [key: string]: string;
}

interface AssignmentItem {
  id: string;
  title: string;
  subjectCode?: string;
  subjectName?: string;
  description?: string;
  rules?: string;
  createdAt?: Timestamp | string | number | null;
  dueDate?: Timestamp | string | number | null;
  status?: string;
  isActive?: boolean;
  submissionLink?: string;
  isTeamWork?: boolean;
  references?: ReferenceMap;
  due?: Date | null;
}

interface SubjectItem {
  id: string;
  code: string;
  name: string;
  trimester?: number;
}

interface SubjectData {
  code?: string;
  name?: string;
  subjectName?: string;
  title?: string;
  trimester?: number;
}

interface AssignmentData {
  title?: string;
  subjectCode?: string;
  description?: string;
  rules?: string;
  createdAt?: Timestamp | string | number | null;
  dueDate?: Timestamp | string | number | null;
  status?: string;
  isActive?: boolean;
  submissionLink?: string;
  isTeamWork?: boolean;
  references?: ReferenceMap;
  links?: ReferenceMap;
}

/* ============================================================
   SKELETON LOADER CARD
============================================================ */

function AssignmentSkeleton() {
  return (
    <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-md animate-pulse">
      <div className="h-6 w-1/2 bg-gray-300 dark:bg-neutral-700 rounded mb-4" />
      <div className="h-4 w-1/3 bg-gray-300 dark:bg-neutral-700 rounded mb-4" />
      <div className="h-3 w-full bg-gray-200 dark:bg-neutral-800 rounded mb-2" />
      <div className="h-3 w-5/6 bg-gray-200 dark:bg-neutral-800 rounded mb-2" />
      <div className="h-3 w-2/3 bg-gray-200 dark:bg-neutral-800 rounded mb-2" />
      <div className="flex gap-3 mt-4">
        <div className="h-8 w-24 bg-gray-300 dark:bg-neutral-700 rounded" />
        <div className="h-8 w-24 bg-gray-300 dark:bg-neutral-700 rounded" />
      </div>
    </div>
  );
}

/* ============================================================
   MAIN PAGE COMPONENT
============================================================ */

export default function AssignmentsPage() {
  const router = useRouter();

  /* ---------------------------------------
     STATE MANAGEMENT
  -----------------------------------------*/
  const [loading, setLoading] = useState(true);
  const [upcoming, setUpcoming] = useState<AssignmentItem[]>([]);
  const [past, setPast] = useState<AssignmentItem[]>([]);
  const [showPast, setShowPast] = useState(false);

  const [viewed, setViewed] = useState<string[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(Date.now());

  /* FILTERS */
  const [trimester, setTrimester] = useState<number | "all">("all");
  const [subjectCodeFilter, setSubjectCodeFilter] = useState<string>("all");
  const [pastRangeOption, setPastRangeOption] = useState<
    "7" | "30" | "custom" | "all"
  >("all");

  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [trimesterList, setTrimesterList] = useState<number[]>([]);
  const [filteredPast, setFilteredPast] = useState<AssignmentItem[]>([]);

  const [adminTrimester, setAdminTrimester] = useState<number | null>(null);

  /* Submission Modal State */
  const [submissionModalOpen, setSubmissionModalOpen] = useState(false);
  const [currentAssignment, setCurrentAssignment] = useState<AssignmentItem | null>(null);
  const [submissionUrl, setSubmissionUrl] = useState("");
  const [teamNumber, setTeamNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [userRoll, setUserRoll] = useState<string>("");
  const [userSubmissions, setUserSubmissions] = useState<Record<string, { url: string; submittedAt: any; teamNumber?: string }>>({});

  /* Used to trigger confetti ONCE */
  const confettiCooldown = useRef<{ [key: string]: boolean }>({});

  /* ============================================================
     REALTIME CLOCK
  ============================================================= */
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  /* ============================================================
     LOAD VIEWED + COMPLETED
  ============================================================= */
  useEffect(() => {
    const v = localStorage.getItem("viewedAssignments");
    if (v) setViewed(JSON.parse(v));

    const c = localStorage.getItem("completedAssignments");
    if (c) setCompleted(JSON.parse(c));
  }, []);

  const markViewed = (id: string) => {
    if (!viewed.includes(id)) {
      const next = [...viewed, id];
      setViewed(next);
      localStorage.setItem("viewedAssignments", JSON.stringify(next));
    }
  };

  const triggerConfetti = () => {
    confetti({
      particleCount: 180,
      spread: 90,
      startVelocity: 40,
      origin: { y: 0.7 },
    });
  };

  const toggleCompleted = (id: string) => {
    const isCompleted = completed.includes(id);

    const next = isCompleted
      ? completed.filter((x) => x !== id)
      : [...completed, id];

    setCompleted(next);
    localStorage.setItem("completedAssignments", JSON.stringify(next));

    // Trigger confetti ONLY when marking completed (not unmarking)
    if (!isCompleted) {
      // prevent double triggers
      if (!confettiCooldown.current[id]) {
        confettiCooldown.current[id] = true;
        triggerConfetti();
        setTimeout(() => {
          confettiCooldown.current[id] = false;
        }, 1500);
      }
    }
  };

  /* ============================================================
     AUTH CHECK
  ============================================================= */
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) router.push("/login");
      else {
        // Extract roll number from email (e.g., mb721@nitt.edu -> MB721)
        const roll = u.email?.split("@")[0]?.toUpperCase() || "";
        setUserRoll(roll);
      }
    });
    return () => unsub();
  }, [router]);

  /* ============================================================
     DATE PARSER
  ============================================================= */
  const parseDate = useCallback((value: unknown): Date | null => {
    if (!value) return null;
    if (value instanceof Timestamp) return value.toDate();

    if (typeof value === "object" && value && "seconds" in value) {
      return new Date((value as { seconds: number }).seconds * 1000);
    }

    const d = new Date(value as string);
    return isNaN(d.getTime()) ? null : d;
  }, []);

  /* ============================================================
     LOAD ADMIN TRIMESTER SETTING
  ============================================================= */
  useEffect(() => {
    const load = async () => {
      try {
        const ref = doc(db, "settings", "appConfig");
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          setAdminTrimester(data.currentTrimester ?? null);
        }
      } catch { }
    };
    load();
  }, []);

  /* ============================================================
     LOAD SUBJECTS
  ============================================================= */
  useEffect(() => {
    const loadSubjects = async () => {
      try {
        const snap = await getDocs(collection(db, "subjects"));
        const list: SubjectItem[] = [];

        snap.forEach((s) => {
          const d = s.data() as SubjectData;
          list.push({
            id: s.id,
            code: d.code ?? s.id,
            name: d.name ?? d.subjectName ?? d.title ?? s.id,
            trimester: typeof d.trimester === "number" ? d.trimester : undefined,
          });
        });

        setSubjects(list);

        const tList = Array.from(
          new Set(
            list
              .map((s) => s.trimester)
              .filter((t): t is number => typeof t === "number")
          )
        ).sort((a, b) => a - b);

        setTrimesterList(tList);
      } catch {
        setSubjects([]);
        setTrimesterList([]);
      }
    };

    loadSubjects();
  }, []);

  /* ============================================================
     LOAD ASSIGNMENTS
  ============================================================= */
  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(collection(db, "assignments"));
        const items: AssignmentItem[] = [];

        for (const docSnap of snap.docs as QueryDocumentSnapshot<DocumentData>[]) {
          const d = docSnap.data() as AssignmentData;

          let subjectName = "";
          if (d.subjectCode) {
            try {
              const sRef = doc(db, "subjects", d.subjectCode);
              const sSnap = await getDoc(sRef);
              if (sSnap.exists()) {
                const sData = sSnap.data() as SubjectData;
                subjectName =
                  sData.name || sData.subjectName || d.subjectCode;
              } else subjectName = d.subjectCode;
            } catch {
              subjectName = d.subjectCode;
            }
          }

          const due = parseDate(d.dueDate);

          items.push({
            id: docSnap.id,
            title: d.title ?? "Untitled",
            subjectCode: d.subjectCode ?? "",
            subjectName,
            description: d.description ?? "",
            rules: d.rules ?? "",
            createdAt: d.createdAt ?? null,
            dueDate: d.dueDate ?? null,
            status: d.status ?? "",
            isActive: d.isActive !== false,
            isTeamWork: d.isTeamWork ?? false,
            submissionLink: d.submissionLink ?? "",
            references: d.links ?? d.references ?? {},
            due,
          });
        }

        console.log("📋 Assignment details:");
        items.forEach((item, index) => {
          console.log(`  ${index + 1}. ${item.title}:`, {
            isActive: item.isActive,
            due: item.due,
            dueDate: item.dueDate,
            id: item.id
          });
        });

        const now = Date.now();

        // Assignments with no due date OR future due date go to "upcoming"
        const upcomingList = items
          .filter((a) => a.isActive && (!a.due || a.due.getTime() >= now))
          .sort((a, b) => {
            if (!a.due) return 1;  // No due date goes to end
            if (!b.due) return -1;
            return a.due.getTime() - b.due.getTime();
          });

        const pastList = items
          .filter((a) => a.isActive && a.due && a.due.getTime() < now)
          .sort((a, b) => b.due!.getTime() - a.due!.getTime());

        console.log("📚 Total assignments loaded:", items.length);
        console.log("📅 Upcoming assignments:", upcomingList.length);
        console.log("📆 Past assignments:", pastList.length);
        console.log("🔍 All assignments:", items);

        setUpcoming(upcomingList);
        setPast(pastList);
        setFilteredPast(pastList);
      } catch {
        setUpcoming([]);
        setPast([]);
        setFilteredPast([]);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, [parseDate]);

  /* ============================================================
     LOAD USER'S EXISTING SUBMISSIONS
  ============================================================= */
  useEffect(() => {
    if (!userRoll) return;

    const fetchSubmissions = async () => {
      try {
        const snap = await getDocs(collection(db, "assignments"));
        const subs: Record<string, { url: string; submittedAt: any }> = {};

        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.submissions && data.submissions[userRoll]) {
            subs[docSnap.id] = data.submissions[userRoll];
          }
        });

        setUserSubmissions(subs);
      } catch (error) {
        console.error("Error loading submissions:", error);
      }
    };

    fetchSubmissions();
  }, [userRoll]);

  /* ============================================================
     APPLY ADMIN DEFAULT TRIMESTER
  ============================================================= */
  useEffect(() => {
    if (adminTrimester !== null) setTrimester(adminTrimester);
    else setTrimester("all");
  }, [adminTrimester]);

  /* ============================================================
     PAST FILTERING LOGIC
  ============================================================= */
  useEffect(() => {
    let res = [...past];

    // Filter by trimester
    if (trimester !== "all") {
      const allowed = subjects
        .filter((s) => s.trimester === trimester)
        .map((s) => s.code);
      res = res.filter((a) => allowed.includes(a.subjectCode || ""));
    }

    // Filter by subjectCode
    if (subjectCodeFilter !== "all") {
      res = res.filter((a) => a.subjectCode === subjectCodeFilter);
    }

    // Filter by past date range
    if (pastRangeOption === "7" || pastRangeOption === "30") {
      const cutoff =
        Date.now() - Number(pastRangeOption) * 24 * 60 * 60 * 1000;
      res = res.filter((a) => a.due && a.due.getTime() >= cutoff);
    }

    // Custom date range
    if (pastRangeOption === "custom" && customFrom && customTo) {
      const from = new Date(customFrom);
      const to = new Date(customTo);

      from.setHours(0, 0, 0, 0);
      to.setHours(23, 59, 59, 999);

      res = res.filter(
        (a) =>
          a.due &&
          a.due.getTime() >= from.getTime() &&
          a.due.getTime() <= to.getTime()
      );
    }

    setFilteredPast(res);
  }, [
    past,
    trimester,
    subjectCodeFilter,
    pastRangeOption,
    customFrom,
    customTo,
    subjects,
  ]);

  /* ============================================================
     COUNTDOWN LOGIC
  ============================================================= */
  const formatCountdown = (due: Date | null): string | null => {
    if (!due) return null;

    const diff = due.getTime() - nowMs;

    if (diff <= 0) return "00:00";
    if (diff > 3600000) return null; // show only last 1-hour countdown

    const m = Math.floor(diff / 1000 / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor((diff / 1000) % 60)
      .toString()
      .padStart(2, "0");

    return `${m}:${s}`;
  };

  /* ============================================================
     DUE TEXT
  ============================================================= */
  const calculateDueText = (due: Date | null) => {
    if (!due) return "No due date";

    const diff = due.getTime() - nowMs;

    if (diff < 0) return "Expired";

    const diffDays = diff / (1000 * 60 * 60 * 24);

    if (diffDays < 1) {
      const diffHours = Math.ceil(diff / (1000 * 60 * 60));
      return `Due in ${diffHours} hour${diffHours === 1 ? "" : "s"}`;
    }

    return `Due in ${Math.ceil(diffDays)} days`;
  };

  /* ============================================================
     COUNTDOWN COLOR LOGIC
  ============================================================= */
  const getCountdownColor = (countdown: string | null) => {
    if (!countdown) return "";
    if (countdown === "00:00") return "bg-red-900";
    const mins = parseInt(countdown.split(":")[0]);
    if (mins < 10) return "bg-red-700";
    if (mins < 30) return "bg-red-500";
    return "bg-amber-500";
  };

  /* ============================================================
     SUBMISSION FUNCTIONS
  ============================================================= */

  const openSubmissionModal = (assignment: AssignmentItem) => {
    setCurrentAssignment(assignment);
    // Check if user has already submitted
    const existingSubmission = userSubmissions[assignment.id];
    setSubmissionUrl(existingSubmission?.url || "");
    setTeamNumber(existingSubmission?.teamNumber || "");
    setSubmissionModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!currentAssignment || !userRoll || !submissionUrl.trim()) {
      alert("Please enter a valid submission URL");
      return;
    }

    if (!submissionUrl.startsWith("http")) {
      alert("URL must start with http:// or https://");
      return;
    }

    if (currentAssignment.isTeamWork && !teamNumber.trim()) {
      alert("Please enter your Team Number");
      return;
    }

    setSubmitting(true);

    try {
      const assignmentRef = doc(db, "assignments", currentAssignment.id);

      // Update the submissions field
      const submissionData: any = {
        url: submissionUrl.trim(),
        submittedAt: serverTimestamp(),
      };

      if (currentAssignment.isTeamWork) {
        submissionData.teamNumber = teamNumber.trim();
      }

      await updateDoc(assignmentRef, {
        [`submissions.${userRoll}`]: submissionData,
      });

      // Update local state
      setUserSubmissions(prev => ({
        ...prev,
        [currentAssignment.id]: {
          url: submissionUrl.trim(),
          submittedAt: new Date(),
          teamNumber: currentAssignment.isTeamWork ? teamNumber.trim() : undefined,
        },
      }));

      alert("✅ Submission successful!");
      setSubmissionModalOpen(false);
      setSubmissionUrl("");
      setTeamNumber("");
    } catch (error) {
      console.error("Submission error:", error);
      alert("❌ Failed to submit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubmission = async (assignmentId: string) => {
    if (!userRoll || !confirm("Are you sure you want to delete your submission?")) {
      return;
    }

    try {
      const assignmentRef = doc(db, "assignments", assignmentId);

      // Remove the submission
      await updateDoc(assignmentRef, {
        [`submissions.${userRoll}`]: null,
      });

      // Update local state
      setUserSubmissions(prev => {
        const updated = { ...prev };
        delete updated[assignmentId];
        return updated;
      });

      alert("🗑️ Submission deleted");
    } catch (error) {
      console.error("Delete error:", error);
      alert("❌ Failed to delete. Please try again.");
    }
  };

  /* ============================================================
     UI RENDER
  ============================================================= */

  if (loading) {
    return (
      <div className="bg-[#e8ecec] dark:bg-neutral-950 min-h-screen p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <AssignmentSkeleton key={i} />
        ))}
      </div>
    );
  }

  const visibleList = showPast ? filteredPast : upcoming;

  const clearFilters = () => {
    setTrimester(adminTrimester ?? "all");
    setSubjectCodeFilter("all");
    setPastRangeOption("all");
    setCustomFrom("");
    setCustomTo("");
    setFilteredPast(past);
  };

  /* ============================================================
     MAIN JSX
  ============================================================= */

  return (
    <div className="min-h-screen bg-[#e8ecec] dark:bg-neutral-950 text-gray-900 dark:text-neutral-100 flex flex-col">

      {/* ============================================================
         HEADER
      ============================================================= */}
      <header className="bg-white dark:bg-neutral-900 border-b shadow-sm">
        <div className="w-full px-4 md:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">

            {/* LEFT SIDE: Title + Mobile Back */}
            <div className="flex items-center justify-between md:justify-start w-full md:w-auto">
              <h1 className="text-lg font-bold">Assignments</h1>

              <button
                onClick={() => router.push("/dashboard")}
                className="border px-3 py-1 rounded-md text-sm md:hidden"
              >
                Back
              </button>
            </div>

            {/* RIGHT SIDE BUTTONS */}
            <div className="flex gap-3 items-center md:ml-auto">
              <button
                onClick={() => {
                  setShowPast((v) => !v);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="bg-indigo-600 dark:bg-indigo-700 text-white px-3 py-1 rounded-md text-sm hover:bg-indigo-700"
              >
                {showPast ? "View Upcoming" : "View Past"}
              </button>

              <button
                onClick={() => router.push("/dashboard")}
                className="border px-3 py-1 rounded-md text-sm hidden md:inline-block"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ============================================================
         FILTER BAR (Past View Only)
      ============================================================= */}
      {showPast && (
        <div className="w-full px-4 md:px-6 mt-4">
          <div className="bg-white dark:bg-neutral-900 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-end gap-4">

            {/* Trimester */}
            <div className="flex flex-col w-full md:w-auto">
              <label className="text-xs text-gray-600 dark:text-neutral-400 mb-1">Trimester</label>
              <select
                aria-label="Trimester filter"
                value={trimester}
                onChange={(e) =>
                  setTrimester(
                    e.target.value === "all" ? "all" : Number(e.target.value)
                  )
                }
                className="border px-3 py-1 rounded-md dark:bg-neutral-800"
              >
                <option value="all">All</option>
                {trimesterList.map((t) => (
                  <option key={t} value={t}>
                    Trimester {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Subject */}
            <div className="flex flex-col w-full md:w-auto">
              <label className="text-xs text-gray-600 dark:text-neutral-400 mb-1">Subject</label>
              <select
                aria-label="Subject filter"
                value={subjectCodeFilter}
                onChange={(e) => setSubjectCodeFilter(e.target.value)}
                className="border px-3 py-1 rounded-md min-w-[180px] dark:bg-neutral-800"
              >
                <option value="all">All Subjects</option>
                {subjects
                  .filter((s) =>
                    trimester === "all" ? true : s.trimester === trimester
                  )
                  .map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
              </select>
            </div>

            {/* Past Range */}
            <div className="flex flex-col w-full md:w-auto">
              <label className="text-xs text-gray-600 dark:text-neutral-400 mb-1">Past range</label>
              <select
                aria-label="Past range filter"
                value={pastRangeOption}
                onChange={(e) =>
                  setPastRangeOption(
                    e.target.value as "7" | "30" | "custom" | "all"
                  )
                }
                className="border px-3 py-1 rounded-md dark:bg-neutral-800"
              >
                <option value="all">All past</option>
                <option value="7">Past 7 days</option>
                <option value="30">Past 30 days</option>
                <option value="custom">Custom range</option>
              </select>
            </div>

            {/* Custom Date Range */}
            {pastRangeOption === "custom" && (
              <div className="flex gap-2 items-end">
                <div className="flex flex-col">
                  <label className="text-xs text-gray-600 dark:text-neutral-400 mb-1">From</label>
                  <input
                    aria-label="From date"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="border px-3 py-1 rounded-md dark:bg-neutral-800"
                  />
                </div>

                <div className="flex flex-col">
                  <label className="text-xs text-gray-600 dark:text-neutral-400 mb-1">To</label>
                  <input
                    aria-label="To date"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="border px-3 py-1 rounded-md dark:bg-neutral-800"
                  />
                </div>
              </div>
            )}

            {/* Filter Buttons */}
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => setFilteredPast([...filteredPast])}
                className="bg-indigo-600 dark:bg-indigo-700 text-white px-3 py-1 rounded-md text-sm"
              >
                Apply
              </button>

              <button
                onClick={clearFilters}
                className="border px-3 py-1 rounded-md text-sm"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
         MAIN CONTENT
      ============================================================= */}
      <main className="flex-grow w-full px-4 md:px-6 py-8 pb-24">

        {visibleList.length === 0 && (
          <div className="text-center text-gray-500 dark:text-neutral-400 py-10">
            {showPast
              ? "No assignments found with selected filters."
              : "No assignments available."}
          </div>
        )}

        {/* ASSIGNMENTS GRID */}
        <div className="grid gap-5 grid-cols-1 md:grid-cols-2">

          {visibleList.map((a) => {
            const created = parseDate(a.createdAt);
            const due = a.due ?? parseDate(a.dueDate);

            const hoursSince =
              created ? (nowMs - created.getTime()) / 3600000 : 999;

            const showNew = hoursSince < 24 && !viewed.includes(a.id);

            const countdown = formatCountdown(due);
            const dueText = calculateDueText(due);

            const countdownColor = getCountdownColor(countdown);

            const isCompleted = completed.includes(a.id);
            const isExpired = due ? due.getTime() < nowMs : false;

            /* PRIORITY BADGES */
            let priorityBadge = null;
            if (!showPast) {
              if (dueText.startsWith("Due in 1 hour") || dueText.startsWith("Due today")) {
                priorityBadge = (
                  <span className="px-2 py-0.5 text-xs bg-red-600 text-white rounded-full">
                    Urgent
                  </span>
                );
              } else if (dueText.startsWith("Due in 1 day")) {
                priorityBadge = (
                  <span className="px-2 py-0.5 text-xs bg-amber-500 text-white rounded-full">
                    Upcoming
                  </span>
                );
              }
            }

            return (
              <div
                key={a.id}
                className="bg-white dark:bg-neutral-900 p-5 rounded-2xl shadow-md transition hover:shadow-xl hover:-translate-y-1"
              >
                {/* COMPLETED BADGE (top-left) */}
                <div className="flex items-center gap-2">


                  {showNew && (
                    <span className="px-2 py-1 bg-red-500 text-white text-xs rounded-full animate-[fadeInScale_0.4s_ease]">
                      NEW
                    </span>
                  )}

                  {priorityBadge}
                </div>

                {/* HEADER */}
                <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2">
                  {/* Title + NEW Badge */}
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-semibold">{a.title}</h2>

                      {showNew && (
                        <span className="px-2 py-1 bg-red-500 text-white text-xs rounded-full animate-[fadeInScale_0.4s_ease]">
                          NEW
                        </span>
                      )}

                      {a.isTeamWork && (
                        <span className="px-2 py-1 bg-purple-600 text-white text-xs rounded-full">
                          Team Work
                        </span>
                      )}

                      {priorityBadge}
                    </div>

                    {a.subjectName && (
                      <div className="text-gray-600 dark:text-neutral-400 text-sm">
                        {a.subjectName}
                      </div>
                    )}
                  </div>

                  {/* Countdown */}
                  <div className="flex flex-col items-end gap-2">
                    {!showPast && (
                      <div className="bg-indigo-50 dark:bg-indigo-800 text-indigo-700 dark:text-white px-3 py-1 rounded-md text-sm font-medium">
                        {dueText}
                      </div>
                    )}

                    {countdown && (
                      <div
                        className={`${countdownColor} ${countdownColor ? "animate-pulse" : ""
                          } text-white text-sm px-2 py-1 rounded-md font-mono`}
                      >
                        {countdown}
                      </div>
                    )}
                  </div>
                </div>

                {/* COMPLETED TOGGLE */}
                <div className="mt-3 flex justify-end">
                  <span
                    onClick={() => toggleCompleted(a.id)}
                    className={`px-3 py-1 text-xs rounded-full cursor-pointer transition ${isCompleted
                      ? "bg-green-600 text-white"
                      : "border border-gray-500 dark:border-neutral-400 text-gray-700 dark:text-neutral-200"
                      }`}
                  >
                    {isCompleted ? "Completed" : "Mark as Completed"}
                  </span>
                </div>

                {/* DESCRIPTION */}
                {a.description && (
                  <p className="mt-4 text-gray-700 dark:text-neutral-300 whitespace-pre-line">
                    {a.description}
                  </p>
                )}

                {/* RULES */}
                {a.rules && (
                  <div className="mt-4 p-4 rounded-lg bg-indigo-50 dark:bg-neutral-800 border-l-4 border-indigo-300 dark:border-indigo-600">
                    <div className="font-bold text-gray-800 dark:text-neutral-100 mb-1">
                      Rules
                    </div>
                    <div className="text-sm text-gray-700 dark:text-neutral-200 whitespace-pre-line">
                      {a.rules}
                    </div>
                  </div>
                )}

                {/* REFERENCES / SUBMIT BUTTON */}
                <div className="mt-5 grid grid-cols-2 md:grid-cols-3 gap-3">

                  {/* References */}
                  {a.references &&
                    Object.entries(a.references).map(([label, link]) => (
                      <button
                        key={label}
                        onClick={() => {
                          markViewed(a.id);
                          window.open(link, "_blank");
                        }}
                        className="relative overflow-hidden bg-gray-900 dark:bg-neutral-800 text-white px-3 py-2 rounded-md text-sm hover:bg-gray-700 dark:hover:bg-neutral-700 ripple"
                      >
                        {label}
                      </button>
                    ))}

                  {/* NEW SUBMISSION SYSTEM */}
                  {!isExpired && !showPast && (() => {
                    const hasSubmitted = userSubmissions[a.id];

                    if (hasSubmitted) {
                      // User has already submitted
                      return (
                        <>
                          <button
                            onClick={() => openSubmissionModal(a)}
                            className="relative overflow-hidden bg-green-600 text-white px-3 py-2 rounded-md text-sm hover:bg-green-700 ripple"
                          >
                            ✓ Submitted - Edit
                          </button>
                          <button
                            onClick={() => handleDeleteSubmission(a.id)}
                            className="relative overflow-hidden bg-red-600 text-white px-3 py-2 rounded-md text-sm hover:bg-red-700 ripple"
                          >
                            Delete
                          </button>
                        </>
                      );
                    } else {
                      // User hasn't submitted yet
                      return (
                        <button
                          onClick={() => {
                            markViewed(a.id);
                            openSubmissionModal(a);
                          }}
                          className="relative overflow-hidden bg-indigo-600 dark:bg-indigo-700 text-white px-3 py-2 rounded-md text-sm hover:bg-indigo-700 ripple"
                        >
                          Submit Assignment
                        </button>
                      );
                    }
                  })()}
                </div>

                {/* DEADLINE */}
                <div className="mt-4 text-base text-gray-500 dark:text-neutral-400 font-medium">
                  Deadline:{" "}
                  {due
                    ? due.toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                    : "No deadline"}
                </div>
              </div>
            );
          })}

        </div>
      </main>

      {/* SUBMISSION MODAL */}
      {submissionModalOpen && currentAssignment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl max-w-lg w-full p-6">
            <h2 className="text-2xl font-bold mb-4">
              {userSubmissions[currentAssignment.id] ? "Edit Submission" : "Submit Assignment"}
            </h2>

            <p className="text-gray-700 dark:text-neutral-300 mb-4">
              <strong>{currentAssignment.title}</strong>
            </p>

            <div className="space-y-4 mb-6">
              {currentAssignment.isTeamWork && (
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Team Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={teamNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      // Allow only digits and max length 2
                      if (/^\d{0,2}$/.test(val)) {
                        setTeamNumber(val);
                      }
                    }}
                    placeholder="e.g. 5"
                    className="w-full px-4 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700"
                    disabled={submitting}
                  />
                  <p className="text-[10px] text-gray-500 mt-1">Two digits max (0-99)</p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-2">
                  Submission Link (Google Drive, OneDrive, etc.)
                </label>
                <input
                  type="url"
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-4 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700"
                  disabled={submitting}
                />
                <p className="text-xs text-gray-500 dark:text-neutral-400 mt-1">
                  Make sure your link is publicly accessible or shared with your instructor
                </p>
              </div>
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setSubmissionModalOpen(false);
                  setSubmissionUrl("");
                  setTeamNumber("");
                }}
                className="px-4 py-2 border rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting || !submissionUrl.trim()}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? "Submitting..." : userSubmissions[currentAssignment.id] ? "Update" : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="fixed bottom-0 left-0 w-full bg-white dark:bg-neutral-900 border-t py-3 text-center text-sm text-gray-600 dark:text-neutral-400 shadow-sm">
        © {new Date().getFullYear()} NITT DoMS — All rights reserved.
      </footer>
    </div>
  );
}

/* ============================================================
   RIPPLE EFFECT STYLE
============================================================ */
const rippleStyle = `
.ripple::after {
  content: "";
  position: absolute;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  background: rgba(255,255,255,0.5);
  opacity: 0;
  pointer-events: none;
  animation: ripple 0.6s ease-out;
}

@keyframes ripple {
  0% {
    transform: scale(1);
    opacity: 0.7;
  }
  100% {
    transform: scale(12);
    opacity: 0;
  }
}

@keyframes fadeInScale {
  0% { opacity: 0; transform: scale(0.7); }
  100% { opacity: 1; transform: scale(1); }
}
`;

if (typeof document !== "undefined" && !document.getElementById("global-ripple")) {
  const styleTag = document.createElement("style");
  styleTag.id = "global-ripple";
  styleTag.innerHTML = rippleStyle;
  document.head.appendChild(styleTag);
}
