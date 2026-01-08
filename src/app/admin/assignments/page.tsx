"use client";

/* ============================================================================
   IMPORTS — REACT / FIREBASE / UI / EXCEL
============================================================================ */

import React, {
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  collection,
  query,
  orderBy,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  Timestamp,
  serverTimestamp,
  onSnapshot,
  DocumentData,
  getDoc,
  deleteField,
} from "firebase/firestore";

import { db } from "@/firebase";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import { toast } from "sonner";

import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  FileText,
  Download,
} from "lucide-react";

import * as XLSX from "xlsx";

/* ============================================================================
   TYPES
============================================================================ */

interface SubmissionEntry {
  url: string;
  submittedAt: Timestamp;
  teamNumber?: string;
}

interface LinksMap {
  [label: string]: string;
}

interface Assignment {
  id: string; // Firestore doc id (NOT stored as field)
  title: string;
  subjectCode: string;
  description: string;
  rules: string;
  links: LinksMap;
  submissionLink: string;
  dueDate: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  isActive: boolean;
  enableCountdown: boolean;
  isTeamWork: boolean;
  submissions?: Record<string, SubmissionEntry>;
}

interface LinkRow {
  label: string;
  url: string;
}

interface Subject {
  id: string;
  name: string;
  code: string;
  trimester: number;
}

interface FormState {
  title: string;
  trimester: number;
  subjectCode: string;
  description: string;
  rules: string;
  submissionLink: string;
  dueDate: string; // datetime-local
  isActive: boolean;
  enableCountdown: boolean;
  isTeamWork: boolean;
  customId?: string; // Optional custom doc ID
  links: LinkRow[];
}

/* ============================================================================
   SMALL HELPERS
============================================================================ */

function isTimestamp(value: unknown): value is Timestamp {
  return !!(value && typeof value === "object" && "toDate" in value);
}

function safeToDate(value: Timestamp | null): Date | null {
  if (!value) return null;
  if (isTimestamp(value)) return value.toDate();
  return null;
}

// For upcoming/past sorting
function categorizeAssignments(list: Assignment[]) {
  const now = Date.now();

  const toDueMs = (a: Assignment): number | null => {
    if (!a.dueDate || !isTimestamp(a.dueDate)) return null;
    return a.dueDate.toDate().getTime();
  };

  const upcoming: Assignment[] = [];
  const past: Assignment[] = [];

  list.forEach((a) => {
    const dueMs = toDueMs(a);
    if (dueMs === null) {
      // No due date → treat as upcoming, shown first
      upcoming.push(a);
    } else if (dueMs >= now) {
      upcoming.push(a);
    } else {
      past.push(a);
    }
  });

  // Sort upcoming:
  // 1) No due date first
  // 2) Then nearest due date
  upcoming.sort((a, b) => {
    const aMs = toDueMs(a);
    const bMs = toDueMs(b);
    if (aMs === null && bMs === null) return 0;
    if (aMs === null) return -1;
    if (bMs === null) return 1;
    return aMs - bMs;
  });

  // Sort past: most recently expired first
  past.sort((a, b) => {
    const aMs = toDueMs(a) ?? 0;
    const bMs = toDueMs(b) ?? 0;
    return bMs - aMs;
  });

  return { upcoming, past };
}

/* ============================================================================
   NETWORK BANNER
============================================================================ */

function NetworkBanner() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div className="w-full bg-red-600 text-white py-2 px-4 text-center mb-2 rounded">
      ⚠️ You are offline — changes will not sync to Firestore.
    </div>
  );
}

/* ============================================================================
   DEV PANEL (OPTIONAL DEBUG)
============================================================================ */

function DevPanel({ data }: { data: unknown }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-2 left-2 z-50">
      <Button
        variant="outline"
        onClick={() => setOpen((v) => !v)}
        className="text-xs py-1 px-2"
      >
        Dev
      </Button>

      {open && (
        <pre className="p-3 mt-2 rounded bg-black text-green-400 max-h-80 overflow-auto w-80 text-xs shadow-xl">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

/* ============================================================================
   SAFE FIRESTORE CALL
============================================================================ */

async function safeCall<T>(
  fn: () => Promise<T>,
  label: string
): Promise<T | null> {
  try {
    const res = await fn();
    return res;
  } catch (err) {
    console.error(`${label} Error:`, err);
    toast("Error", { description: `${label} failed. Check console.` });
    return null;
  }
}

/* ============================================================================
   MAIN COMPONENT
============================================================================ */

export default function AdminAssignmentsPage() {
  // Core state
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  const [current, setCurrent] = useState<Assignment | null>(null);

  // Tabs
  const [viewTab, setViewTab] = useState<"upcoming" | "past">("upcoming");

  // Panel (Create/Edit)
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<Assignment | null>(null);

  // Other modals
  const [openDelete, setOpenDelete] = useState(false);
  const [openSubs, setOpenSubs] = useState(false);

  // Network local state (banner only)
  const [, setNetworkStatus] = useState(true);

  // Subjects from Firebase
  const [allSubjects, setAllSubjects] = useState<Subject[]>([]);
  const [filteredSubjects, setFilteredSubjects] = useState<Subject[]>([]);

  // Form
  const [form, setForm] = useState<FormState>({
    title: "",
    trimester: 1,
    subjectCode: "",
    description: "",
    rules: "",
    submissionLink: "",
    dueDate: "",
    isActive: true,
    enableCountdown: false,
    isTeamWork: false,
    links: [{ label: "", url: "" }],
  });

  // Pagination (per tab)
  const [pageSize] = useState(10);
  const [visibleUpcoming, setVisibleUpcoming] = useState(10);
  const [visiblePast, setVisiblePast] = useState(10);

  // Track saving state
  const [saving, setSaving] = useState(false);

  /* --------------------------------------------------------------------------
    NETWORK LISTENER (GLOBAL)
  -------------------------------------------------------------------------- */

  useEffect(() => {
    const updateOnline = () => setNetworkStatus(true);
    const updateOffline = () => setNetworkStatus(false);

    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOffline);
    setNetworkStatus(navigator.onLine);

    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOffline);
    };
  }, []);

  /* --------------------------------------------------------------------------
    LOAD + REALTIME SYNC ASSIGNMENTS
  -------------------------------------------------------------------------- */

  const mapDocToAssignment = useCallback((id: string, d: DocumentData): Assignment => {
    // Check 'links', 'viewLink', and 'references' (from screenshot)
    let linksFromDoc: LinksMap = d.links || d.viewLink || d.references || {};

    // Handle Array format (if stored as [{label, url}, ...])
    if (Array.isArray(linksFromDoc)) {
      const newMap: LinksMap = {};
      linksFromDoc.forEach((item: any) => {
        if (item.label && item.url) {
          newMap[item.label] = item.url;
        }
      });
      linksFromDoc = newMap;
    }

    return {
      id,
      title: d.title ?? "",
      subjectCode: d.subjectCode ?? "",
      description: d.description ?? "",
      rules: d.rules ?? "",
      links: linksFromDoc,
      submissionLink: d.submissionLink ?? "",
      dueDate: d.dueDate ?? null,
      createdAt: d.createdAt ?? null,
      updatedAt: d.updatedAt ?? null,
      isActive: d.isActive ?? true,
      enableCountdown: d.enableCountdown ?? false,
      isTeamWork: d.isTeamWork ?? false,

      submissions: d.submissions || {},
    };
  }, []);

  useEffect(() => {
    // Remove orderBy to prevent filtering of pending writes (where createdAt is null)
    const q = query(collection(db, "assignments"));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Assignment[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push(mapDocToAssignment(docSnap.id, d));
        });

        // Client-side sort: Newer created first.
        // Treat null createdAt (pending write) as "now" (or very new) so it appears at top.
        list.sort((a, b) => {
          const tA = a.createdAt ? a.createdAt.toMillis() : Date.now() + 999999;
          const tB = b.createdAt ? b.createdAt.toMillis() : Date.now() + 999999;
          return tB - tA;
        });

        setAssignments(list);
        setLoading(false);
      },
      (err) => {
        console.error("Realtime Error:", err);
        toast("Sync Error", { description: "Live updates failed." });
        setLoading(false);
      }
    );

    return () => unsub();
  }, [mapDocToAssignment]);

  /* --------------------------------------------------------------------------
    FETCH SUBJECTS FROM FIREBASE
  -------------------------------------------------------------------------- */

  useEffect(() => {
    const q = query(collection(db, "subjects"));

    const unsub = onSnapshot(
      q,
      (snap) => {
        console.log("🔍 Fetching subjects...");
        const list: Subject[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          console.log("📄 Raw Subject Doc:", docSnap.id, d); // Log raw data

          // Handle potential field name mismatches and type conversion
          const rawTrimester = d.trimester ?? d.Trimester ?? 1;
          const parsedTrimester = typeof rawTrimester === 'string' ? parseInt(rawTrimester, 10) : rawTrimester;

          list.push({
            id: docSnap.id,
            // Check both 'subjectName' (from screenshot) and 'name' (fallback)
            name: d.subjectName ?? d.name ?? "Unknown Subject",
            // Check both 'subjectCode' (from screenshot) and 'code' (fallback)
            code: d.subjectCode ?? d.code ?? "Unknown Code",
            trimester: isNaN(parsedTrimester) ? 1 : parsedTrimester,
          });
        });
        console.log("✅ Parsed Subjects List:", list);
        setAllSubjects(list);

        if (list.length === 0) {
          toast("Warning", { description: "Found 0 subjects in 'subjects' collection. Check Firebase." });
        }
      },
      (err) => {
        console.error("Subjects Fetch Error:", err);
      }
    );

    return () => unsub();
  }, []);

  /* --------------------------------------------------------------------------
    FILTER SUBJECTS BY TRIMESTER
  -------------------------------------------------------------------------- */

  useEffect(() => {
    const filtered = allSubjects.filter((s) => s.trimester === form.trimester);
    setFilteredSubjects(filtered);
  }, [form.trimester, allSubjects]);

  /* --------------------------------------------------------------------------
    FORM HELPERS
  -------------------------------------------------------------------------- */

  const resetForm = () => {
    setForm({
      title: "",
      trimester: 1,
      subjectCode: "",
      description: "",
      rules: "",
      submissionLink: "",
      dueDate: "",
      isActive: true,
      enableCountdown: false,
      isTeamWork: false,
      customId: "",
      links: [{ label: "", url: "" }],
    });
  };

  const validateForm = (input: FormState): string | null => {
    if (!input.title.trim()) return "Title is required.";
    if (!input.subjectCode.trim()) return "Subject code is required.";
    if (!input.description.trim()) return "Description is required.";

    if (input.submissionLink && !input.submissionLink.startsWith("http")) {
      return "Submission link must start with http or https.";
    }

    for (const row of input.links) {
      if (!row.label && !row.url) continue;
      if (row.label && !row.url) return `URL missing for label "${row.label}".`;
      if (!row.label && row.url) return "Label is required for each URL.";
      if (row.url && !row.url.startsWith("http")) {
        return `URL "${row.url}" must start with http or https.`;
      }
    }

    if (input.dueDate) {
      const dt = new Date(input.dueDate);
      if (isNaN(dt.getTime())) return "Invalid due date.";
    }

    return null;
  };

  const linksArrayToMap = (rows: LinkRow[]): LinksMap => {
    const map: LinksMap = {};
    rows.forEach((row) => {
      const label = row.label.trim();
      const url = row.url.trim();
      if (label && url) map[label] = url;
    });
    return map;
  };

  const linksMapToArray = (map: LinksMap): LinkRow[] => {
    const entries = Object.entries(map);
    if (entries.length === 0) return [{ label: "", url: "" }];
    return entries.map(([label, url]) => ({ label, url }));
  };

  /* --------------------------------------------------------------------------
    CREATE ASSIGNMENT
  -------------------------------------------------------------------------- */

  const createAssignment = async () => {
    if (saving) return;

    const error = validateForm(form);
    if (error) {
      toast("Invalid Input", { description: error });
      return;
    }

    setSaving(true);

    let ref;
    if (form.customId && form.customId.trim()) {
      // Use custom ID
      const cleanId = form.customId.trim().replace(/\s+/g, "-");
      ref = doc(db, "assignments", cleanId);

      // Optional: Check if exists first to avoid overwrite? 
      // For now, setDoc will overwrite. User requested "set by admin".
    } else {
      // Auto-generate
      ref = doc(collection(db, "assignments"));
    }

    const payload = {
      // no "id" field stored, only doc id
      title: form.title.trim(),
      subjectCode: form.subjectCode.trim(),
      description: form.description.trim(),
      rules: form.rules.trim(),
      submissionLink: form.submissionLink.trim(),
      links: linksArrayToMap(form.links),
      dueDate: form.dueDate
        ? Timestamp.fromDate(new Date(form.dueDate))
        : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      isActive: form.isActive,
      enableCountdown: form.enableCountdown,
      isTeamWork: form.isTeamWork,
      submissions: {}, // required for student page stability
    };

    const ok = await safeCall(() => setDoc(ref, payload), "Create Assignment");

    if (ok === null) {
      setSaving(false);
      return;
    }

    toast("Created", { description: "Assignment added successfully." });
    setPanelOpen(false);
    resetForm();
    setSaving(false);
  };

  /* --------------------------------------------------------------------------
    OPEN EDIT
  -------------------------------------------------------------------------- */

  const openEditForm = (assignment: Assignment) => {
    setSelected(assignment);

    // Find trimester from subjects list based on subjectCode
    const subject = allSubjects.find((s) => s.code === assignment.subjectCode);
    const trimester = subject?.trimester ?? 1;

    setForm({
      title: assignment.title,
      trimester: trimester,
      subjectCode: assignment.subjectCode,
      description: assignment.description,
      rules: assignment.rules,
      submissionLink: assignment.submissionLink,
      dueDate:
        assignment.dueDate && isTimestamp(assignment.dueDate)
          ? assignment.dueDate.toDate().toISOString().slice(0, 16)
          : "",
      isActive: assignment.isActive,
      enableCountdown: assignment.enableCountdown,
      isTeamWork: assignment.isTeamWork,
      links: linksMapToArray(assignment.links),
    });

    setPanelMode("edit");
    setPanelOpen(true);
  };

  /* --------------------------------------------------------------------------
    SAVE EDIT
  -------------------------------------------------------------------------- */

  const saveEdit = async () => {
    if (!selected || saving) return;

    const error = validateForm(form);
    if (error) {
      toast("Invalid Input", { description: error });
      return;
    }

    setSaving(true);
    console.log("Attempting update on ID:", selected.id);
    const ref = doc(db, "assignments", selected.id);
    console.log("Update Path:", ref.path);

    const payload = {
      title: form.title.trim(),
      subjectCode: form.subjectCode.trim(),
      description: form.description.trim(),
      rules: form.rules.trim(),
      submissionLink: form.submissionLink.trim(),
      links: linksArrayToMap(form.links),
      dueDate: form.dueDate
        ? Timestamp.fromDate(new Date(form.dueDate))
        : null,
      isActive: form.isActive,
      enableCountdown: form.enableCountdown,
      isTeamWork: form.isTeamWork,
      updatedAt: serverTimestamp(),
    };

    const ok = await safeCall(() => updateDoc(ref, payload), "Update Assignment");

    if (ok === null) {
      console.log("UpdateDoc failed (ok is null)");
      setSaving(false);
      return;
    }

    toast("Updated", { description: "Assignment updated successfully." });
    setPanelOpen(false);
    setSelected(null);
    setSaving(false);
  };

  /* --------------------------------------------------------------------------
    DELETE ASSIGNMENT
  -------------------------------------------------------------------------- */

  const confirmDeleteAssignment = async () => {
    if (!current || saving) return;

    setSaving(true);
    const ref = doc(db, "assignments", current.id);
    const ok = await safeCall(() => deleteDoc(ref), "Delete Assignment");

    if (ok === null) {
      setSaving(false);
      return;
    }

    toast("Deleted", { description: "Assignment removed." });
    setOpenDelete(false);
    setCurrent(null);
    setSaving(false);
  };

  /* --------------------------------------------------------------------------
    EXPORT TO EXCEL
  -------------------------------------------------------------------------- */

  const exportExcel = () => {
    if (assignments.length === 0) {
      toast("No Data", { description: "There are no assignments to export." });
      return;
    }

    const rows = assignments.map((a) => ({
      Title: a.title,
      SubjectCode: a.subjectCode,
      Description: a.description,
      Rules: a.rules,

      SubmissionLink: a.submissionLink,
      Links: Object.entries(a.links || {})
        .map(([label, url]) => `${label}: ${url}`)
        .join(" | "),
      DueDate:
        a.dueDate && isTimestamp(a.dueDate)
          ? a.dueDate.toDate().toLocaleString()
          : "",
      Active: a.isActive ? "Yes" : "No",
      EnableCountdown: a.enableCountdown ? "Yes" : "No",
      CreatedAt:
        a.createdAt && isTimestamp(a.createdAt)
          ? a.createdAt.toDate().toLocaleString()
          : "",
      UpdatedAt:
        a.updatedAt && isTimestamp(a.updatedAt)
          ? a.updatedAt.toDate().toLocaleString()
          : "",
      SubmissionCount: Object.keys(a.submissions || {}).length,
    }));

    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Assignments");
    XLSX.writeFile(book, `assignments_${Date.now()}.xlsx`);

    toast("Exported", { description: "Excel downloaded successfully." });
  };

  const downloadSubmissionsExcel = async (assignment: Assignment) => {
    const subs = assignment.submissions || {};
    const rolls = Object.keys(subs);

    if (rolls.length === 0) {
      toast("No Submissions", { description: "This assignment has no submissions yet." });
      return;
    }

    toast("Preparing Download", { description: "Fetching student details..." });

    const rows = await Promise.all(rolls.map(async (roll, index) => {
      const entry = subs[roll];
      let name = "";
      try {
        const studentDoc = await getDoc(doc(db, "students", roll));
        if (studentDoc.exists()) {
          name = studentDoc.data().name || "";
        }
      } catch (e) {
        console.error("Error fetching student name for", roll, e);
      }

      return {
        "S.No": index + 1,
        "Roll No": roll,
        "Name": name,
        "Timestamp": entry.submittedAt && isTimestamp(entry.submittedAt)
          ? entry.submittedAt.toDate().toLocaleString()
          : "",
        "Submission Link": entry.url,
      };
    }));

    const sheet = XLSX.utils.json_to_sheet(rows);

    // Add hyperlink for Submission Link column (E)
    // "Submission Link" is the 5th column (index 4)
    if (sheet['!ref']) {
      const range = XLSX.utils.decode_range(sheet['!ref']);
      for (let R = 1; R <= range.e.r; ++R) { // start from 1 to skip header
        const cellAddress = { c: 4, r: R }; // column E (0-indexed)
        const cellRef = XLSX.utils.encode_cell(cellAddress);
        const url = rows[R - 1]["Submission Link"];
        if (url) {
          if (!sheet[cellRef]) sheet[cellRef] = { t: 's', v: url };
          sheet[cellRef].l = { Target: url };
        }
      }
    }

    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Submissions");

    // Filename: Title_assignment_Date_HH-MM.xlsx
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB').replace(/\//g, '-'); // DD-MM-YYYY
    const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    const fileName = `${assignment.title}_assignment_${dateStr}_${timeStr}.xlsx`;

    XLSX.writeFile(book, fileName);

    toast("Exported", { description: "Submissions downloaded successfully." });
  };

  /* --------------------------------------------------------------------------
    SUBMISSION MANAGEMENT (EDIT / DELETE)
  -------------------------------------------------------------------------- */

  const handleDeleteSubmission = async (assignmentId: string, rollNo: string) => {
    if (saving) return;
    console.log("Attempting to delete submission:", assignmentId, rollNo);
    setSaving(true);
    try {
      const ref = doc(db, "assignments", assignmentId);
      await updateDoc(ref, {
        [`submissions.${rollNo}`]: deleteField()
      });
      toast("Deleted", { description: `Submission for ${rollNo} removed.` });

      // Update local state to reflect change immediately without waiting for snapshot
      setAssignments(prev => prev.map(a => {
        if (a.id === assignmentId && a.submissions) {
          const newSubs = { ...a.submissions };
          delete newSubs[rollNo];
          return { ...a, submissions: newSubs };
        }
        return a;
      }));
    } catch (e) {
      console.error("Delete Submission Error:", e);
      toast("Error", { description: "Failed to delete submission. Check console for details." });
    } finally {
      setSaving(false);
    }
  };

  const handleEditSubmission = async (assignmentId: string, rollNo: string, newUrl: string) => {
    if (saving) return;
    if (!newUrl.trim().startsWith("http")) {
      toast("Invalid URL", { description: "URL must start with http or https" });
      return;
    }

    setSaving(true);
    try {
      const ref = doc(db, "assignments", assignmentId);
      await updateDoc(ref, {
        [`submissions.${rollNo}.url`]: newUrl.trim()
      });
      toast("Updated", { description: `Submission for ${rollNo} updated.` });
    } catch (e) {
      console.error("Update Submission Error:", e);
      toast("Error", { description: "Failed to update submission." });
    } finally {
      setSaving(false);
    }
  };

  /* --------------------------------------------------------------------------
    VIEW MODE (UPCOMING / PAST)
  -------------------------------------------------------------------------- */

  const { upcoming, past } = categorizeAssignments(assignments);
  const visible =
    viewTab === "upcoming"
      ? upcoming.slice(0, visibleUpcoming)
      : past.slice(0, visiblePast);

  /* ============================================================================
     RENDER
  ============================================================================ */

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 text-gray-900 flex items-center justify-center">
        <div className="flex items-center gap-2 text-gray-600">
          <Loader2 className="animate-spin w-5 h-5" />
          Loading assignments…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <NetworkBanner />

      {/* TOP BAR */}
      <div className="sticky top-0 z-40 bg-white border-b shadow-sm">
        <div className="flex items-center justify-between px-4 py-3">
          <h1 className="text-xl font-bold">Admin — Assignments</h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.href = '/admin'}
          >
            Back
          </Button>
        </div>
      </div>

      <div className="p-6">
        {/* HEADER */}
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-3">
              Manage Assignments
            </h2>
            <p className="text-gray-600 mt-1">
              Create, update and monitor assignments. Changes are
              reflected live on the student page.
            </p>
          </div>

          <div className="flex gap-2 mt-2 md:mt-0">
            <Button
              onClick={() => {
                resetForm();
                setPanelMode("create");
                setSelected(null);
                setPanelOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" />
              New Assignment
            </Button>
          </div>
        </div>

        {/* TABS */}
        <div className="flex gap-2 mb-3">
          <Button
            variant={viewTab === "upcoming" ? "default" : "outline"}
            onClick={() => setViewTab("upcoming")}
          >
            Upcoming ({upcoming.length})
          </Button>
          <Button
            variant={viewTab === "past" ? "default" : "outline"}
            onClick={() => setViewTab("past")}
          >
            Past ({past.length})
          </Button>
        </div>

        {/* LIST */}
        <div className="max-w-5xl mx-auto">
          <AssignmentList
            visible={visible}
            viewTab={viewTab}
            visibleUpcoming={visibleUpcoming}
            upcomingLength={upcoming.length}
            visiblePast={visiblePast}
            pastLength={past.length}
            pageSize={pageSize}
            onLoadMoreUpcoming={() => setVisibleUpcoming((c) => c + pageSize)}
            onLoadMorePast={() => setVisiblePast((c) => c + pageSize)}
            onEdit={openEditForm}
            onDelete={(a) => {
              setCurrent(a);
              setOpenDelete(true);
            }}
            onViewSubs={(a) => {
              setCurrent(a);
              setOpenSubs(true);
            }}
            onExport={downloadSubmissionsExcel}
            onDeleteSubmission={handleDeleteSubmission}
            onEditSubmission={handleEditSubmission}
          />
        </div>
      </div>

      {/* SLIDE-IN PANEL — FULL SCREEN ON MOBILE, 1/2 ON DESKTOP */}
      <div
        className={`fixed right-0 top-0 h-full w-full md:w-1/2 bg-white shadow-2xl border-l transform transition-transform duration-300 z-50 overflow-hidden flex flex-col ${panelOpen ? "translate-x-0" : "translate-x-full"
          }`}
      >
        <div className="flex-1 overflow-y-auto p-6">
          <h2 className="text-2xl font-semibold mb-4">
            {panelMode === "create" ? "Create Assignment" : "Edit Assignment"}
          </h2>

          <div className="space-y-5">
            {/* Title */}
            {/* Title & Custom ID */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="assignment-title" className="text-sm font-medium">
                  Title
                </label>
                <Input
                  id="assignment-title"
                  className="border p-2 rounded w-full mt-1"
                  value={form.title}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="Eg: Working Capital Case Study"
                />
              </div>

              {panelMode === "create" && (
                <div>
                  <label htmlFor="assignment-custom-id" className="text-sm font-medium">
                    Custom ID <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <Input
                    id="assignment-custom-id"
                    className="border p-2 rounded w-full mt-1"
                    placeholder="e.g. batch-47-task-01"
                    value={form.customId || ""}
                    onChange={(e) => setForm((f) => ({ ...f, customId: e.target.value }))}
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    If blank, a random ID will be generated.
                  </p>
                </div>
              )}
            </div>


            {/* Trimester Selection */}
            <div>
              <label htmlFor="assignment-trimester" className="text-sm font-medium">
                Trimester
              </label>
              <select
                id="assignment-trimester"
                className="border p-2 rounded w-full mt-1"
                value={form.trimester}
                onChange={(e) => {
                  const newTrimester = parseInt(e.target.value);
                  setForm((f) => ({
                    ...f,
                    trimester: newTrimester,
                    subjectCode: "" // Reset subject when trimester changes
                  }));
                }}
              >
                <option value={1}>Trimester 1</option>
                <option value={2}>Trimester 2</option>
                <option value={3}>Trimester 3</option>
                <option value={4}>Trimester 4</option>
                <option value={5}>Trimester 5</option>
                <option value={6}>Trimester 6</option>
              </select>
            </div>

            {/* Subject Selection */}
            <div>
              <label htmlFor="assignment-subject" className="text-sm font-medium">
                Subject
              </label>
              <select
                id="assignment-subject"
                className="border p-2 rounded w-full mt-1"
                value={form.subjectCode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subjectCode: e.target.value }))
                }
              >
                <option value="">Select a subject</option>
                {filteredSubjects.map((subject) => (
                  <option key={subject.id} value={subject.code}>
                    {subject.code} - {subject.name}
                  </option>
                ))}
              </select>
              {filteredSubjects.length === 0 && (
                <p className="text-xs text-amber-600 mt-1">
                  ⚠️ No subjects found for Trimester {form.trimester}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <label htmlFor="assignment-description" className="text-sm font-medium">
                Description
              </label>
              <textarea
                id="assignment-description"
                className="border p-2 rounded w-full mt-1"
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                placeholder="Short description visible to students"
              />
            </div>

            {/* Rules */}
            <div>
              <label htmlFor="assignment-rules" className="text-sm font-medium">
                Rules / Instructions (optional)
              </label>
              <textarea
                id="assignment-rules"
                className="border p-2 rounded w-full mt-1"
                rows={2}
                value={form.rules}
                onChange={(e) =>
                  setForm((f) => ({ ...f, rules: e.target.value }))
                }
                placeholder="Any rules, formatting, word limits, etc."
              />
            </div>

            {/* Submission Link */}
            <div>
              <label htmlFor="assignment-submission-link" className="text-sm font-medium">
                Submission Link (optional)
              </label>
              <Input
                id="assignment-submission-link"
                className="border p-2 rounded w-full mt-1"
                value={form.submissionLink}
                onChange={(e) =>
                  setForm((f) => ({ ...f, submissionLink: e.target.value }))
                }
                placeholder="https://forms.gle/..."
              />
            </div>

            {/* Due Date */}
            <div>
              <label htmlFor="assignment-due-date" className="text-sm font-medium">
                Due Date (optional)
              </label>
              <Input
                id="assignment-due-date"
                type="datetime-local"
                className="border p-2 rounded w-full mt-1"
                value={form.dueDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, dueDate: e.target.value }))
                }
              />
            </div>

            {/* TOGGLES */}
            <div className="space-y-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(form.enableCountdown)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, enableCountdown: e.target.checked }))
                  }
                />
                Enable Countdown
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(form.isActive)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                />
                Active Assignment
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(form.isTeamWork)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isTeamWork: e.target.checked }))
                  }
                />
                Team Work
              </label>
            </div>

            {/* MULTI-LINK SECTION */}
            <div>
              <label className="text-sm font-medium">Reference Links (optional)</label>
              <div className="mt-2 space-y-2">
                {form.links.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      placeholder="Label"
                      className="w-1/3"
                      value={row.label}
                      onChange={(e) => {
                        const newLinks = [...form.links];
                        newLinks[idx] = { ...newLinks[idx], label: e.target.value };
                        setForm((f) => ({ ...f, links: newLinks }));
                      }}
                    />
                    <Input
                      placeholder="https://example.com"
                      className="flex-1"
                      value={row.url}
                      onChange={(e) => {
                        const newLinks = [...form.links];
                        newLinks[idx] = { ...newLinks[idx], url: e.target.value };
                        setForm((f) => ({ ...f, links: newLinks }));
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600"
                      onClick={() => {
                        const newLinks = form.links.filter((_, i) => i !== idx);
                        setForm((f) => ({ ...f, links: newLinks }));
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    links: [...f.links, { label: "", url: "" }],
                  }));
                }}
              >
                <Plus className="w-4 h-4 mr-2" /> Add Link
              </Button>
            </div>
          </div>
        </div>

        {/* STICKY BUTTONS AT BOTTOM */}
        <div className="sticky bottom-0 bg-white py-4 px-6 border-t flex gap-3">
          <button
            className="flex-1 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition disabled:opacity-50"
            onClick={panelMode === "create" ? createAssignment : saveEdit}
            disabled={saving}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin inline" />
                Saving...
              </>
            ) : (
              panelMode === "create" ? "Create" : "Save Changes"
            )}
          </button>

          <button
            className="flex-1 bg-slate-200 px-4 py-2 rounded hover:bg-slate-300 transition"
            onClick={() => {
              setPanelOpen(false);
              if (panelMode === "create") {
                resetForm();
              } else {
                setSelected(null);
              }
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Other Modals */}
      <DeleteModal
        open={openDelete}
        onOpenChange={setOpenDelete}
        saving={saving}
        onDelete={confirmDeleteAssignment}
        onCancel={() => {
          setOpenDelete(false);
          setCurrent(null);
        }}
      />
      <SubmissionsModal
        open={openSubs}
        onOpenChange={setOpenSubs}
        current={current}
        onDeleteSubmission={handleDeleteSubmission}
        onEditSubmission={handleEditSubmission}
      />
    </div>
  );
}



function DeleteModal({
  open,
  onOpenChange,
  saving,
  onDelete,
  onCancel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  onDelete: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete Assignment?</DialogTitle>
          <DialogDescription>
            This cannot be undone. Students will no longer see this assignment.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-end gap-2 mt-4">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Deleting…
              </>
            ) : (
              "Delete"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SubmissionsModal({
  open,
  onOpenChange,
  current,
  onDeleteSubmission,
  onEditSubmission,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: Assignment | null;
  onDeleteSubmission: (assignmentId: string, rollNo: string) => void;
  onEditSubmission: (assignmentId: string, rollNo: string, newUrl: string) => void;
}) {
  const [editingRoll, setEditingRoll] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[75vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Submissions</DialogTitle>
          <DialogDescription>
            List of student submissions for this assignment.
          </DialogDescription>
        </DialogHeader>

        {current && (
          <div className="mt-3 space-y-2">
            {Object.keys(current.submissions || {}).length === 0 ? (
              <div className="text-gray-500 text-sm">No submissions yet.</div>
            ) : (
              Object.entries(current.submissions!).map(([roll, sub]) => (
                <div
                  key={roll}
                  className="p-3 border rounded-md flex flex-col gap-2"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-semibold">{roll}</p>
                      <p className="text-xs text-gray-500">
                        {sub.submittedAt.toDate().toLocaleString()}
                      </p>
                      {sub.teamNumber && (
                        <p className="text-xs text-indigo-600 font-medium">
                          Team: {sub.teamNumber}
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <a
                        href={sub.url}
                        target="_blank"
                        className="text-blue-600 underline text-sm"
                        rel="noreferrer"
                      >
                        View
                      </a>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => {
                          setEditingRoll(roll);
                          setEditUrl(sub.url);
                        }}
                      >
                        <Pencil className="w-3 h-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-red-600"
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete submission for ${roll}?`)) {
                            onDeleteSubmission(current.id, roll);
                          }
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>

                  {editingRoll === roll && (
                    <div className="flex gap-2 mt-2">
                      <Input
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="New URL"
                        className="h-8 text-sm"
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          onEditSubmission(current.id, roll, editUrl);
                          setEditingRoll(null);
                        }}
                      >
                        Save
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingRoll(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignmentList({
  visible,
  viewTab,
  visibleUpcoming,
  upcomingLength,
  visiblePast,
  pastLength,
  pageSize,
  onLoadMoreUpcoming,
  onLoadMorePast,
  onEdit,
  onDelete,
  onViewSubs,
  onExport,
  onDeleteSubmission,
  onEditSubmission,
}: {
  visible: Assignment[];
  viewTab: "upcoming" | "past";
  visibleUpcoming: number;
  upcomingLength: number;
  visiblePast: number;
  pastLength: number;
  pageSize: number;
  onLoadMoreUpcoming: () => void;
  onLoadMorePast: () => void;
  onEdit: (a: Assignment) => void;
  onDelete: (a: Assignment) => void;
  onViewSubs: (a: Assignment) => void;
  onExport: (a: Assignment) => void;
  onDeleteSubmission: (assignmentId: string, rollNo: string) => void;
  onEditSubmission: (assignmentId: string, rollNo: string, newUrl: string) => void;
}) {
  if (visible.length === 0) {
    return (
      <div className="text-gray-500 text-sm mt-4">
        No assignments in this view.
      </div>
    );
  }

  return (
    <div className="space-y-3 mt-4">
      {visible.map((a) => {
        const due = safeToDate(a.dueDate);
        const created = safeToDate(a.createdAt);

        return (
          <div
            key={a.id}
            className="border rounded-lg p-4 bg-white shadow-sm flex flex-col gap-3"
          >
            <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-lg">{a.title}</h3>
                  {!a.isActive && (
                    <span className="text-xs px-2 py-1 bg-gray-200 rounded">
                      Inactive
                    </span>
                  )}
                  {a.isTeamWork && (
                    <span className="text-xs px-2 py-1 bg-purple-100 text-purple-700 border border-purple-200 rounded">
                      Team Work
                    </span>
                  )}
                </div>
                {a.subjectCode && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {a.subjectCode}
                  </p>
                )}

                {a.description && (
                  <p className="text-sm text-gray-700 mt-2">
                    {a.description}
                  </p>
                )}

                {a.rules && (
                  <div className="mt-2 text-xs text-gray-600 whitespace-pre-line bg-indigo-50 px-3 py-2 rounded-md border border-indigo-100">
                    <span className="font-semibold">Rules: </span>
                    {a.rules}
                  </div>
                )}

                {/* Links */}
                {Object.keys(a.links || {}).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {Object.entries(a.links).map(([label, url]) => (
                      <Button
                        key={label}
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(url, "_blank")}
                        className="flex items-center gap-1"
                      >
                        <FileText className="w-3 h-3" />
                        {label}
                      </Button>
                    ))}
                  </div>
                )}

                {/* Submission link info (just for admin awareness) */}
                {a.submissionLink && (
                  <p className="mt-2 text-xs text-gray-500">
                    Submission link:{" "}
                    <span className="underline break-all">
                      {a.submissionLink}
                    </span>
                  </p>
                )}

                {/* Dates */}
                <div className="mt-3 text-xs text-gray-500 flex flex-wrap gap-4">
                  <span>
                    Created:{" "}
                    {created
                      ? created.toLocaleString("en-IN")
                      : "Not set"}
                  </span>
                  <span>
                    Due:{" "}
                    {due
                      ? due.toLocaleString("en-IN")
                      : "No due date"}
                  </span>
                  {a.updatedAt && isTimestamp(a.updatedAt) && (
                    <span>
                      Updated:{" "}
                      {a.updatedAt.toDate().toLocaleString("en-IN")}
                    </span>
                  )}
                  <span>
                    Submissions:{" "}
                    {Object.keys(a.submissions || {}).length}
                  </span>
                </div>
              </div>

              {/* ACTIONS - Desktop: Column layout */}
              <div className="hidden md:flex flex-col gap-2 min-w-[110px]">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(a)}
                  className="flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDelete(a)}
                  className="flex items-center gap-1 text-red-600"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onViewSubs(a)}
                >
                  View Submissions
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onExport(a)}
                  className="flex items-center gap-1"
                  title="Download Submissions as Excel"
                >
                  <Download className="w-3 h-3" /> Export
                </Button>
              </div>
            </div>

            {/* ACTIONS - Mobile: Row layout at bottom */}
            <div className="flex md:hidden flex-wrap gap-2 mt-2 pt-3 border-t">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEdit(a)}
                className="flex items-center gap-1 flex-1"
              >
                <Pencil className="w-3 h-3" /> Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDelete(a)}
                className="flex items-center gap-1 text-red-600 flex-1"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onViewSubs(a)}
                className="flex-1"
              >
                View Submissions
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onExport(a)}
                className="flex items-center gap-1 flex-1"
                title="Download Submissions as Excel"
              >
                <Download className="w-3 h-3" /> Export
              </Button>
            </div>
          </div>
        );
      })}

      {/* Load more per tab */}
      {viewTab === "upcoming" &&
        visibleUpcoming < upcomingLength && (
          <div className="flex justify-center mt-2">
            <Button
              variant="outline"
              onClick={onLoadMoreUpcoming}
            >
              Load more
            </Button>
          </div>
        )}

      {viewTab === "past" &&
        visiblePast < pastLength && (
          <div className="flex justify-center mt-2">
            <Button
              variant="outline"
              onClick={onLoadMorePast}
            >
              Load more
            </Button>
          </div>
        )}
    </div>
  );
}