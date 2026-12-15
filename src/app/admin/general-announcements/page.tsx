"use client";

// ------------------------------------------------------
// 📌 IMPORTS
// ------------------------------------------------------
import React, { 
  useEffect, 
  useState, 
  useMemo, 
  useRef 
} from "react";
import { MoreVertical } from "lucide-react";
import {
  collection,
  getDocs,
  query,
  orderBy,
  Timestamp,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  serverTimestamp,
  onSnapshot,
} from "firebase/firestore";
import { toast } from "sonner";
import { db, auth } from "@/firebase";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Info } from "lucide-react";
import * as XLSX from "xlsx";
import { onAuthStateChanged } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";

const fn = httpsCallable(getFunctions(), "sendNotification");

await fn({
  title: "New Announcement",
  body: "Check the portal for details",
});

// ------------------------------------------------------
// 📌 TYPES
// ------------------------------------------------------
interface Announcement {
  id: string;
  title: string;
  description: string;
  rules: string;
  eventDate: Timestamp | null;
  enableCountdown: boolean;
  isActive: boolean;
  rsvpEnabled: boolean;
  rsvpClosed: boolean;
  viewLink: { [key: string]: string };
  rsvpList: { [roll: string]: { time: string | null } };
  withdrawList: { [roll: string]: { time: string | null } };
  createdAt: Timestamp;
}

type RSVPMap = Record<string, { time: string | null }>;

interface ExcelRow {
  SNo: number;
  Roll: string;
  Name: string;
  Time: string;
}

interface CellStyle {
  font?: {
    bold?: boolean;
    name?: string;
    sz?: number;
  };
  alignment?: {
    horizontal?: string;
  };
  border?: {
    top?: { style: string; color: { rgb: string } };
    bottom?: { style: string; color: { rgb: string } };
    left?: { style: string; color: { rgb: string } };
    right?: { style: string; color: { rgb: string } };
  };
}

interface StyledCell extends XLSX.CellObject {
  s?: CellStyle;
}

// ------------------------------------------------------
// 📌 COMPONENT START
// ------------------------------------------------------
export default function AdminGeneralAnnouncements() {
  // ----------------------------------------------------
  // 📌 AUTH STATE
  // ----------------------------------------------------
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // ----------------------------------------------------
  // 📌 MAIN LIST STATE
  // ----------------------------------------------------
  const [allData, setAllData] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  // ----------------------------------------------------
  // 📌 TOP FILTERS
  // ----------------------------------------------------
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortType, setSortType] = useState("newest");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  // ----------------------------------------------------
  // 📌 ANNOUNCEMENT ROW MENU
  // ----------------------------------------------------
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // ----------------------------------------------------
  // 📌 PANEL (Create/Edit announcement)
  // ----------------------------------------------------
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<Announcement | null>(null);

  // ----------------------------------------------------
  // 📌 FORM INPUTS
  // ----------------------------------------------------
  const [docId, setDocId] = useState("");
  const [docIdExists, setDocIdExists] = useState(false);

  const [titleInput, setTitleInput] = useState("");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [rulesInput, setRulesInput] = useState("");
  const [eventDateInput, setEventDateInput] = useState("");

  const [enableCountdown, setEnableCountdown] = useState<boolean>(false);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [rsvpEnabled, setRsvpEnabled] = useState<boolean>(false);
  const [rsvpClosed, setRsvpClosed] = useState<boolean>(false);

  // ----------------------------------------------------
  // 📌 MULTI-LINK MANAGEMENT
  // ----------------------------------------------------
  const [links, setLinks] = useState<{ [key: string]: string }>({});
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");

  // ----------------------------------------------------
  // 📌 MODALS (Delete + Preview)
  // ----------------------------------------------------
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<Announcement | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<Announcement | null>(null);

  // ----------------------------------------------------
  // 📌 TOOLTIP (Doc-ID guide)
  // ----------------------------------------------------
  const [showTooltip, setShowTooltip] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // ----------------------------------------------------
  // 📌 RSVP/WITHDRAW LIST MODAL
  // ----------------------------------------------------
  const [listModalOpen, setListModalOpen] = useState(false);
  const [listModalItem, setListModalItem] = useState<Announcement | null>(null);
  const [listModalItemId, setListModalItemId] = useState<string | null>(null);

  const [viewListType, setViewListType] = useState<"rsvp" | "withdraw">("rsvp");
  const [listSearch, setListSearch] = useState("");
  const [listSort, setListSort] =
    useState<"newest" | "oldest" | "az" | "za">("newest");

  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const itemsPerPage = 10;

  // ----------------------------------------------------
  // 📌 REMOVE (single/bulk)
  // ----------------------------------------------------
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [removeMode, setRemoveMode] = useState<"single" | "bulk">("single");
  const [pendingRoll, setPendingRoll] = useState<string | null>(null);

  // ----------------------------------------------------
  // 📌 ADD NEW RSVP ENTRY (from admin panel)
  // ----------------------------------------------------
  const [newRsvpRoll, setNewRsvpRoll] = useState("");
  const [newRsvpError, setNewRsvpError] = useState("");

  // ----------------------------------------------------
  // 📌 LIST MODAL PAGE SIZE
  // ----------------------------------------------------
  const [listPageSize, setListPageSize] = useState(itemsPerPage);

  // ----------------------------------------------------
  // 📌 STUDENTS MAP (for displaying names)
  // ----------------------------------------------------
  const [studentsMap, setStudentsMap] = useState<Record<string, string>>({});

  // ------------------------------------------------------
  // 📌 AUTH CHECK (Must be before any conditional returns)
  // ------------------------------------------------------
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setIsAdmin(false);
        setAuthChecked(true);
        return;
      }

      const roll = user.email?.split("@")[0]?.toUpperCase();
      if (!roll) {
        setIsAdmin(false);
        setAuthChecked(true);
        return;
      }

      try {
        const ref = doc(db, "students", roll);
        const snap = await getDoc(ref);
        
        if (!snap.exists()) {
          setIsAdmin(false);
          setAuthChecked(true);
          return;
        }

        const data = snap.data();
        const role = data.role?.toLowerCase?.();
        
        if (role === "admin") {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
        }
      } catch (err) {
        console.error("Error checking admin role:", err);
        setIsAdmin(false);
      }

      setAuthChecked(true);
    });

    return () => unsub();
  }, []);

  // ------------------------------------------------------
  // 📌 AUTO-CLOSE TOOLTIP (Click outside)
  // ------------------------------------------------------
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target as Node)) {
        setShowTooltip(false);
      }
    }
    if (showTooltip) {
      document.addEventListener("click", handleClickOutside);
    }
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showTooltip]);

  // ------------------------------------------------------
  // 📌 FETCH ANNOUNCEMENTS WITH REAL-TIME UPDATES
  // ------------------------------------------------------
  useEffect(() => {
    setLoading(true);

    const q = query(
      collection(db, "general-announcements"),
      orderBy("createdAt", "desc")
    );

    // Real-time listener
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Announcement[] = snapshot.docs.map((d) => ({
          ...(d.data() as Announcement),
          id: d.id,
        }));

        setAllData(list);
        setLoading(false);
      },
      (error) => {
        console.error("Error fetching announcements:", error);
        toast.error("Failed to load announcements");
        setLoading(false);
      }
    );

    // Cleanup listener on unmount
    return () => unsubscribe();
  }, []);

  // ------------------------------------------------------
  // 📌 LOAD STUDENTS MAP (only if admin)
  // ------------------------------------------------------
  useEffect(() => {
    if (!isAdmin) return;

    const fetchNames = async () => {
      const snap = await getDocs(collection(db, "students"));
      const map: Record<string, string> = {};

      snap.forEach((docu) => {
        map[docu.id] = docu.data().name || "Unknown";
      });

      setStudentsMap(map);
    };

    fetchNames();
  }, [isAdmin]);

  // ------------------------------------------------------
  // 📌 REAL-TIME LISTENER FOR SPECIFIC ANNOUNCEMENT (Modal)
  // ------------------------------------------------------
  useEffect(() => {
    if (!listModalItemId) return;

    const docRef = doc(db, "general-announcements", listModalItemId);
    
    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const updatedItem = {
            ...(snapshot.data() as Announcement),
            id: snapshot.id,
          };
          setListModalItem(updatedItem);
        }
      },
      (error) => {
        console.error("Error listening to announcement:", error);
      }
    );

    return () => unsubscribe();
  }, [listModalItemId]);

  // ------------------------------------------------------
  // 📌 FILTER + SORT (Memoized)
  // ------------------------------------------------------
  const filtered = useMemo(() => {
    let data = [...allData];

    if (searchText.trim()) {
      data = data.filter((x) =>
        x.title.toLowerCase().includes(searchText.toLowerCase())
      );
    }

    if (statusFilter === "active") data = data.filter((x) => x.isActive);
    if (statusFilter === "past") data = data.filter((x) => !x.isActive);

    if (dateStart) {
      const start = new Date(dateStart).getTime();
      data = data.filter(
        (x) => x.eventDate && x.eventDate.toMillis() >= start
      );
    }

    if (dateEnd) {
      const end = new Date(dateEnd).getTime();
      data = data.filter(
        (x) => x.eventDate && x.eventDate.toMillis() <= end
      );
    }

    // Sorting with null check
    if (sortType === "newest")
      data.sort((a, b) => 
        (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)
      );

    if (sortType === "oldest")
      data.sort((a, b) => 
        (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0)
      );

    if (sortType === "eventAsc")
      data.sort(
        (a, b) =>
          (a.eventDate?.toMillis() || 0) -
          (b.eventDate?.toMillis() || 0)
      );

    if (sortType === "eventDesc")
      data.sort(
        (a, b) =>
          (b.eventDate?.toMillis() || 0) -
          (a.eventDate?.toMillis() || 0)
      );

    return data;
  }, [
    allData,
    searchText,
    statusFilter,
    sortType,
    dateStart,
    dateEnd,
  ]);



  // ------------------------------------------------------
  // 📌 NORMALIZE HELPERS FOR RSVP / WITHDRAW LISTS
  // ------------------------------------------------------
  const normalizeRsvpList = (raw: Announcement["rsvpList"]): RSVPMap => {
    if (!raw || typeof raw !== 'object') return {};
    return raw;
  };

  const normalizeWithdrawList = (
    raw: Announcement["withdrawList"]
  ): RSVPMap => {
    if (!raw || typeof raw !== 'object') return {};
    return raw;
  };

  // ------------------------------------------------------
  // 📌 EXCEL EXPORT (Attendees / Withdrawn / Not Responded)
  // ------------------------------------------------------
  const exportExcel = async (a: Announcement) => {
    if (!a) return;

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

    const rsvpList: RSVPMap = normalizeRsvpList(a.rsvpList);
    const withdrawList: RSVPMap = normalizeWithdrawList(a.withdrawList);

    const studentSnap = await getDocs(collection(db, "students"));
    const students: Record<string, { name: string }> = {};

    studentSnap.forEach((docu) => {
      const dat = docu.data() as { name?: string };
      students[docu.id] = { name: dat.name ?? "Unknown" };
    });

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

    const createSheet = (rows: ExcelRow[]): XLSX.WorkSheet => {
      const aoa: (string | number)[][] = [];

      aoa.push([`${safeTitle}`, "", "", ""]);
      aoa.push([`Event Date: ${eventDateStr}`, "", "", ""]);
      aoa.push([`Report as on: ${generatedStr}`, "", "", ""]);
      aoa.push(["", "", "", ""]);

      aoa.push(["S. No", "Roll Number", "Student Name", "Timestamp"]);

      rows.forEach((r) => {
        aoa.push([r.SNo, r.Roll, r.Name, r.Time]);
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);

      ws["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
      ];

      const range = XLSX.utils.decode_range(ws["!ref"] as string);

      for (let R = range.s.r; R <= range.e.r; R++) {
        for (let C = range.s.c; C <= range.e.c; C++) {
          const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
          const cell = ws[cellRef] as StyledCell;
          if (!cell) continue;

          cell.s = cell.s || {};

          if (R >= 0 && R <= 2) {
            cell.s.font = {
              bold: true,
              name: "Times New Roman",
              sz: 14,
            };
            cell.s.alignment = { horizontal: "center" };
            continue;
          }

          if (R === 4) {
            cell.s.font = {
              bold: true,
              name: "Times New Roman",
              sz: 12,
            };
            cell.s.alignment = { horizontal: "center" };
            cell.s.border = {
              top: { style: "thin", color: { rgb: "000000" } },
              bottom: { style: "thin", color: { rgb: "000000" } },
              left: { style: "thin", color: { rgb: "000000" } },
              right: { style: "thin", color: { rgb: "000000" } },
            };
            continue;
          }

          if (R > 4) {
            cell.s.font = {
              bold: false,
              name: "Times New Roman",
              sz: 12,
            };
            cell.s.border = {
              top: { style: "thin", color: { rgb: "000000" } },
              bottom: { style: "thin", color: { rgb: "000000" } },
              left: { style: "thin", color: { rgb: "000000" } },
              right: { style: "thin", color: { rgb: "000000" } },
            };

            if (C === 0 || C === 1) {
              cell.s.alignment = { horizontal: "center" };
            }
          }
        }
      }

      ws["!cols"] = [
        { wch: 8 },
        { wch: 14 },
        { wch: 30 },
        { wch: 24 },
      ];

      return ws;
    };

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

  // ------------------------------------------------------
  // 📌 FIRESTORE: CREATE ANNOUNCEMENT
  // ------------------------------------------------------
  const createAnnouncement = async () => {
    if (!docId.trim()) return;

    const ref = doc(db, "general-announcements", docId);
    const exists = await getDoc(ref);
    if (exists.exists()) {
      setDocIdExists(true);
      return;
    }

    await setDoc(ref, {
      id: docId,
      title: titleInput || "",
      description: descriptionInput || "",
      rules: rulesInput || "",
      eventDate: eventDateInput
        ? Timestamp.fromDate(new Date(eventDateInput))
        : null,
      enableCountdown: enableCountdown || false,
      isActive: isActive ?? true,
      rsvpEnabled: rsvpEnabled || false,
      rsvpClosed: rsvpClosed || false,
      viewLink: links || {},
      rsvpList: {},
      withdrawList: {},
      createdAt: serverTimestamp(),
    });

    toast.success("Announcement created!");
    setPanelOpen(false);
  };

  // ------------------------------------------------------
  // 📌 FIRESTORE: UPDATE ANNOUNCEMENT
  // ------------------------------------------------------
  const updateAnnouncement = async () => {
    if (!selected) return;
    const ref = doc(db, "general-announcements", selected.id);

    await updateDoc(ref, {
      title: titleInput || "",
      description: descriptionInput || "",
      rules: rulesInput || "",
      eventDate: eventDateInput
        ? Timestamp.fromDate(new Date(eventDateInput))
        : null,
      enableCountdown: enableCountdown || false,
      isActive: isActive ?? true,
      rsvpEnabled: rsvpEnabled || false,
      rsvpClosed: rsvpClosed || false,
      viewLink: links || {},
    });

    toast.success("Announcement updated!");
    setPanelOpen(false);
  };

  // ------------------------------------------------------
  // 📌 FIRESTORE: DELETE ANNOUNCEMENT
  // ------------------------------------------------------
  const handleConfirmDelete = async (item: Announcement) => {
    const ref = doc(db, "general-announcements", item.id);
    await deleteDoc(ref);
    // No need to manually update allData - real-time listener handles it
    toast.success("Announcement deleted!");
  };

  // ------------------------------------------------------
  // 📌 FIRESTORE: DUPLICATE ANNOUNCEMENT
  // ------------------------------------------------------
  const duplicate = async (item: Announcement) => {
    const newId = item.id + "-copy";
    const ref = doc(db, "general-announcements", newId);
    const exists = await getDoc(ref);
    if (exists.exists()) {
      toast.error("Duplicate already exists!");
      return;
    }

    await setDoc(ref, {
      id: newId,
      title: item.title,
      description: item.description,
      rules: item.rules,
      eventDate: item.eventDate || null,
      enableCountdown: item.enableCountdown,
      isActive: item.isActive,
      rsvpEnabled: item.rsvpEnabled,
      rsvpClosed: item.rsvpClosed,
      viewLink: item.viewLink,
      rsvpList: item.rsvpList,
      withdrawList: item.withdrawList,
      createdAt: serverTimestamp(),
    });

    toast.success("Announcement duplicated!");
  };

  // ------------------------------------------------------
  // 📌 SAVE HANDLER
  // ------------------------------------------------------
  const handleSave = async () => {
    if (docId.includes(" ") || docId.length !== 9) {
      setDocIdExists(true);
      return;
    }
    if (panelMode === "create") await createAnnouncement();
    else await updateAnnouncement();
  };

  // ------------------------------------------------------
  // 📌 RSVP ADD (ADMIN MANUAL ADD)
  // ------------------------------------------------------
  const handleAddRsvp = async () => {
    if (!listModalItem) return;

    const roll = newRsvpRoll.trim().toUpperCase();
    if (!roll) {
      setNewRsvpError("Roll number is required.");
      return;
    }

    const ref = doc(db, "general-announcements", listModalItem.id);
    const currentRsvp = listModalItem.rsvpList || {};

    const studentDoc = await getDoc(doc(db, "students", roll));
    if (!studentDoc.exists()) {
      setNewRsvpError("Student not found in students collection.");
      return;
    }

    const updatedRsvp = {
      ...currentRsvp,
      [roll]: {
        time: new Date().toISOString(),
      },
    };

    await updateDoc(ref, { rsvpList: updatedRsvp });

    setListModalItem({
      ...listModalItem,
      rsvpList: updatedRsvp,
    });

    setNewRsvpRoll("");
    setNewRsvpError("");
    toast.success("Student added to RSVP list!");
  };

  // ------------------------------------------------------
  // 📌 REMOVE / MOVE (RSVP → WITHDRAW or delete)
  // ------------------------------------------------------
  const handleRemoveSelected = async (mode: "single" | "bulk", roll?: string) => {
    if (!listModalItem) return;

    setRemoveMode(mode);
    setPendingRoll(roll || null);
    setRemoveConfirmOpen(true);
  };

  const applyRemoveAction = async (action: "delete" | "move") => {
    if (!listModalItem) return;

    const ref = doc(db, "general-announcements", listModalItem.id);

    const rawRsvp = { ...(listModalItem.rsvpList || {}) };
    const rawWithdraw = { ...(listModalItem.withdrawList || {}) };

    const targetRolls =
      removeMode === "single" && pendingRoll
        ? [pendingRoll]
        : [...selectedRows];

    targetRolls.forEach((roll) => {
      if (viewListType === "rsvp") {
        if (action === "move") {
          rawWithdraw[roll] = {
            time: new Date().toISOString(),
          };
        }
        delete rawRsvp[roll];
      } else {
        delete rawWithdraw[roll];
      }
    });

    await updateDoc(ref, {
      rsvpList: rawRsvp,
      withdrawList: rawWithdraw,
    });

    setListModalItem({
      ...listModalItem,
      rsvpList: rawRsvp,
      withdrawList: rawWithdraw,
    });

    setSelectedRows([]);
    setPendingRoll(null);
    setRemoveConfirmOpen(false);
    toast.success(action === "move" ? "Student(s) moved to withdraw" : "Student(s) removed");
  };

  // ------------------------------------------------------
  // 📌 CONDITIONAL RENDERS (After all hooks)
  // ------------------------------------------------------
  if (!authChecked) {
    return (
      <div className="w-full h-screen flex items-center justify-center text-lg">
        Checking permissions...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center text-red-600">
        <h1 className="text-2xl font-semibold mb-3">Access Denied</h1>
        <p className="text-sm text-slate-500">You are not authorized to view this page.</p>
      </div>
    );
  }

  // ------------------------------------------------------
  // 📌 RENDER
  // ------------------------------------------------------
  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-slate-50">
      {/* LEFT SIDE — MAIN LIST + FILTERS */}
      <div className="w-full border-r p-4 md:p-6 space-y-4">
        {/* HEADER */}
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-semibold">General Announcements</h1>
          <Button
            className="bg-blue-600 text-white"
            onClick={() => {
              setPanelMode("create");
              setPanelOpen(true);
              setSelected(null);
              setDocId("");
              setTitleInput("");
              setDescriptionInput("");
              setRulesInput("");
              setEventDateInput("");
              setEnableCountdown(false);
              setIsActive(true);
              setRsvpEnabled(false);
              setRsvpClosed(false);
              setLinks({});
              setDocIdExists(false);
            }}
          >
            + Create
          </Button>
        </div>

        {/* FILTERS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            placeholder="Search title..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />

          <select
            className="border p-2 rounded-md"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            title="Filter by status"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="past">Past</option>
          </select>

          <select
            className="border p-2 rounded-md"
            value={sortType}
            onChange={(e) => setSortType(e.target.value)}
            title="Sort announcements"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="eventAsc">Event Date Asc</option>
            <option value="eventDesc">Event Date Desc</option>
          </select>

          <div className="flex gap-2">
            <Input
              type="date"
              value={dateStart}
              onChange={(e) => setDateStart(e.target.value)}
            />
            <Input
              type="date"
              value={dateEnd}
              onChange={(e) => setDateEnd(e.target.value)}
            />
          </div>
        </div>

        {/* LIST */}
        <div className="space-y-3 pt-3">
          {loading ? (
            <p className="text-sm text-slate-600">Loading...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center text-slate-500 py-10">
              <p className="text-lg font-medium">No announcements yet</p>
              <p className="text-sm">Create a new announcement using the button above</p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="bg-white p-4 rounded-xl shadow hover:shadow-md border transition-all hover:scale-[1.01] flex justify-between items-start"
              >
                <div className="flex-1">
                  <h2 className="font-medium text-lg">{item.title}</h2>
                  <p className="text-xs text-slate-500">
                    Created:{" "}
                    {item.createdAt 
                      ? new Date(item.createdAt.toMillis()).toLocaleString()
                      : "Just now"}
                  </p>
                </div>

                {/* ROW DROPDOWN */}
               <div className="relative ml-2">
                  <button
                    onClick={() =>
                      setOpenMenu(openMenu === item.id ? null : item.id)
                    }
                    className="text-slate-600 hover:text-black p-2 rounded-lg hover:bg-slate-100 transition"
                    aria-label={`Options for ${item.title}`}
                    title={`Options for ${item.title}`}
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>

                  {openMenu === item.id && (
                    <div className="absolute right-0 mt-2 w-44 bg-white shadow-lg rounded-xl border z-20 text-sm animate-in fade-in zoom-in-95 duration-150">
                      <button
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 rounded-t-xl"
                        onClick={() => {
                          setPanelMode("edit");
                          setSelected(item);
                          setDocId(item.id);
                          setTitleInput(item.title || "");
                          setDescriptionInput(item.description || "");
                          setRulesInput(item.rules || "");
                          setEventDateInput(
                            item.eventDate
                              ? new Date(
                                  item.eventDate.toMillis()
                                )
                                  .toISOString()
                                  .slice(0, 16)
                              : ""
                          );
                          setEnableCountdown(item.enableCountdown || false);
                          setIsActive(item.isActive ?? true);
                          setRsvpEnabled(item.rsvpEnabled || false);
                          setRsvpClosed(item.rsvpClosed || false);
                          setLinks(item.viewLink || {});
                          setPanelOpen(true);
                          setOpenMenu(null);
                        }}
                      >
                        Edit
                      </button>

                      <button
                        className="w-full text-left px-4 py-2 hover:bg-slate-100"
                        onClick={() => {
                          duplicate(item);
                          setOpenMenu(null);
                        }}
                      >
                        Duplicate
                      </button>

                      <button
                        className="w-full text-left px-4 py-2 hover:bg-slate-100"
                        onClick={() => {
                          setPreviewItem(item);
                          setPreviewOpen(true);
                          setOpenMenu(null);
                        }}
                      >
                        Preview
                      </button>

                      {/* Only show View Lists if RSVP is enabled */}
                      {item.rsvpEnabled && (
                        <button
                          className="w-full text-left px-4 py-2 hover:bg-slate-100"
                          onClick={() => {
                            setListModalItem(item);
                            setListModalItemId(item.id);
                            setViewListType("rsvp");
                            setListModalOpen(true);
                            setSelectedRows([]);
                            setListSearch("");
                            setPage(1);
                            setOpenMenu(null);
                          }}
                        >
                          View Lists
                        </button>
                      )}

                      <button
                        className="w-full text-left px-4 py-2 text-red-600 hover:bg-red-50 rounded-b-xl"
                        onClick={() => {
                          setDeleteItem(item);
                          setDeleteOpen(true);
                          setOpenMenu(null);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SLIDE-IN PANEL — FULL SCREEN ON MOBILE, 1/2 ON DESKTOP */}
      <div
        className={`fixed right-0 top-0 h-full w-full md:w-1/2 bg-white shadow-2xl border-l transform transition-transform duration-300 z-50 overflow-hidden flex flex-col ${
          panelOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex-1 overflow-y-auto p-6">
          <h2 className="text-2xl font-semibold mb-4">
            {panelMode === "create" ? "Create Announcement" : "Edit Announcement"}
          </h2>

          <div className="space-y-5">
            {/* DOC ID */}
            <div className="relative">
              <label htmlFor="doc-id-input" className="text-sm font-medium">
                Document ID
              </label>

              <div className="flex items-center gap-2 mt-1">
                <input
                  id="doc-id-input"
                  className={`border p-2 rounded w-full ${
                    docIdExists ? "border-red-600" : "border-slate-300"
                  }`}
                  placeholder="Enter unique doc ID (GL2025001)"
                  value={docId}
                  disabled={panelMode === "edit"}
                  onChange={(e) => {
                    const value = e.target.value.toUpperCase();
                    setDocId(value);

                    if (value.includes(" ") || value.length !== 9) {
                      setDocIdExists(true);
                    } else {
                      setDocIdExists(false);
                    }
                  }}
                />

                {/* INFO ICON + TOOLTIP */}
                <div className="relative" ref={tooltipRef}>
                  <Info
                    className="w-5 h-5 text-blue-600 cursor-pointer hover:text-blue-800 transition"
                    onClick={() => setShowTooltip(!showTooltip)}
                  />

                  {showTooltip && (
                    <div
                      id="docid-tooltip-box"
                      className="
                        absolute right-0 top-7
                        bg-black text-white text-xs
                        p-3 rounded-lg w-64 z-50 shadow-xl
                      "
                    >
                      <strong>DOC-ID Format Guide</strong>
                      <br />
                      <br />
                      • 9 characters, no spaces
                      <br />
                      • Prefix: GL = Guest Lecture, IN = Instruction
                      <br />
                      • Next 4 digits: Year (e.g., 2025)
                      <br />
                      • Last 3 digits: Serial (e.g., 001)
                      <br />
                      <br />
                      Example: <strong>GL2025001</strong>
                    </div>
                  )}
                </div>
              </div>

              {docIdExists && (
                <p className="text-red-600 text-xs mt-1">
                  Invalid or already used Document ID. Check length (9) and avoid
                  spaces.
                </p>
              )}
            </div>

            {/* TITLE */}
            <div>
              <label
                htmlFor="announcement-title"
                className="text-sm font-medium"
              >
                Title
              </label>
              <input
                id="announcement-title"
                className="border p-2 rounded w-full mt-1"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Enter announcement title"
              />
            </div>

            {/* DESCRIPTION */}
            <div>
              <label
                htmlFor="announcement-description"
                className="text-sm font-medium"
              >
                Description
              </label>
              <textarea
                id="announcement-description"
                className="border p-2 rounded w-full mt-1"
                rows={3}
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                placeholder="Optional: describe the announcement"
              />
            </div>

            {/* RULES */}
            <div>
              <label
                htmlFor="announcement-rules"
                className="text-sm font-medium"
              >
                Rules (optional)
              </label>
              <textarea
                id="announcement-rules"
                className="border p-2 rounded w-full mt-1"
                rows={2}
                value={rulesInput}
                onChange={(e) => setRulesInput(e.target.value)}
                placeholder="Optional rules or conditions"
              />
            </div>

            {/* EVENT DATE */}
            <div>
              <label
                htmlFor="announcement-event-date"
                className="text-sm font-medium"
              >
                Event Date (optional)
              </label>
              <input
                id="announcement-event-date"
                type="datetime-local"
                className="border p-2 rounded w-full mt-1"
                value={eventDateInput}
                onChange={(e) => setEventDateInput(e.target.value)}
              />
            </div>

            {/* TOGGLES */}
            <div className="space-y-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(enableCountdown)}
                  onChange={(e) => setEnableCountdown(e.target.checked)}
                />
                Enable Countdown
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(isActive)}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Active Announcement
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(rsvpEnabled)}
                  onChange={(e) => setRsvpEnabled(e.target.checked)}
                />
                Enable RSVP
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(rsvpClosed)}
                  onChange={(e) => setRsvpClosed(e.target.checked)}
                />
                Close RSVP
              </label>
            </div>

            {/* MULTI-LINK SECTION */}
            <div>
              <label className="text-sm font-medium">Links (optional)</label>

              {Object.keys(links).length > 0 && (
                <div className="mt-2 space-y-2">
                  {Object.entries(links).map(([label, url]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between bg-slate-100 p-2 rounded"
                    >
                      <div>
                        <p className="text-sm font-medium">{label}</p>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 text-xs underline"
                        >
                          {url}
                        </a>
                      </div>

                      <button
                        className="text-red-600 text-xs"
                        onClick={() => {
                          const updated = { ...links };
                          delete updated[label];
                          setLinks(updated);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new link */}
              <div className="flex gap-2 mt-3">
                <input
                  className="border p-2 rounded w-1/3"
                  placeholder="Label"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                />
                <input
                  className="border p-2 rounded w-full"
                  placeholder="https://example.com"
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                />
                <button
                  className="px-3 py-2 bg-blue-600 text-white rounded"
                  onClick={() => {
                    if (!newLinkLabel.trim() || !newLinkUrl.trim()) return;

                    setLinks({
                      ...links,
                      [newLinkLabel]: newLinkUrl,
                    });

                    setNewLinkLabel("");
                    setNewLinkUrl("");
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* STICKY BUTTONS AT BOTTOM */}
        <div className="sticky bottom-0 bg-white py-4 px-6 border-t flex gap-3">
          <button
            className="flex-1 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition"
            onClick={handleSave}
          >
            {panelMode === "create" ? "Create" : "Save Changes"}
          </button>

          <button
            className="flex-1 bg-slate-200 px-4 py-2 rounded hover:bg-slate-300 transition"
            onClick={() => setPanelOpen(false)}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 📌 RSVP / WITHDRAW LIST MODAL */}
      {/* ========================================================= */}
      {listModalOpen && listModalItem && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white max-w-[480px] w-full max-h-[90vh] overflow-y-auto p-5 rounded-xl shadow-xl animate-in fade-in zoom-in-95 duration-150">

            {/* HEADER */}
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">
                {viewListType === "rsvp" ? "RSVP List" : "Withdraw List"}
              </h2>

              <select
                className="border px-2 py-1 rounded text-sm"
                value={viewListType}
                onChange={(e) => {
                  setViewListType(e.target.value as "rsvp" | "withdraw");
                  setSelectedRows([]);
                  setListSearch("");
                  setPage(1);
                }}
                title="Select list type"
              >
                <option value="rsvp">RSVP</option>
                <option value="withdraw">Withdraw</option>
              </select>
            </div>

            {/* Admin Add to RSVP */}
            {viewListType === "rsvp" && (
              <div className="mb-4 space-y-2">
                <p className="text-sm font-medium">Add student to RSVP list</p>

                <div className="flex gap-2">
                  <Input
                    placeholder="Roll number (e.g., 23B123)"
                    value={newRsvpRoll}
                    onChange={(e) => setNewRsvpRoll(e.target.value)}
                  />
                  <Button className="px-3 py-2 text-sm" onClick={handleAddRsvp}>
                    Add
                  </Button>
                </div>

                {newRsvpError && (
                  <p className="text-xs text-red-600">{newRsvpError}</p>
                )}
              </div>
            )}

            {/* Search + Sort + Page Size */}
            <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
              <Input
                className="w-40"
                placeholder="Search roll..."
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
              />

              <select
                className="border px-2 py-1 rounded text-sm"
                value={listSort}
                onChange={(e) =>
                  setListSort(e.target.value as "newest" | "oldest" | "az" | "za")
                }
                title="Sort list"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="az">A → Z</option>
                <option value="za">Z → A</option>
              </select>

              <select
                className="border px-2 py-1 rounded text-sm"
                value={listPageSize}
                onChange={(e) => setListPageSize(Number(e.target.value))}
                title="Items per page"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            {/* Process List */}
            {(() => {
              const raw =
                viewListType === "rsvp"
                  ? (listModalItem.rsvpList || {})
                  : (listModalItem.withdrawList || {});

              let entries = Object.entries(raw);

              if (listSearch.trim()) {
                entries = entries.filter(([roll]) =>
                  roll.toLowerCase().includes(listSearch.toLowerCase())
                );
              }

              entries.sort(([rA, dA], [rB, dB]) => {
                const tA = new Date(dA.time || "").getTime();
                const tB = new Date(dB.time || "").getTime();

                switch (listSort) {
                  case "newest":
                    return tB - tA;
                  case "oldest":
                    return tA - tB;
                  case "az":
                    return rA.localeCompare(rB);
                  case "za":
                    return rB.localeCompare(rA);
                  default:
                    return 0;
                }
              });

              const totalPages = Math.ceil(entries.length / listPageSize) || 1;
              const paginated = entries.slice(
                (page - 1) * listPageSize,
                page * listPageSize
              );

              return (
                <>
                  {/* BULK REMOVE BUTTON */}
                  {selectedRows.length > 0 && (
                    <button
                      className="bg-red-600 text-white px-3 py-2 rounded mb-3 text-sm hover:bg-red-700 transition"
                      onClick={() => handleRemoveSelected("bulk")}
                    >
                      Remove Selected ({selectedRows.length})
                    </button>
                  )}

                  {/* EMPTY STATE */}
                  {entries.length === 0 ? (
                    <div className="text-center text-slate-500 py-10">
                      <p className="text-lg font-medium">
                        {viewListType === "rsvp" ? "No RSVPs yet" : "No withdrawals yet"}
                      </p>
                      <p className="text-sm">
                        {viewListType === "rsvp" 
                          ? "Students will appear here when they RSVP" 
                          : "Withdrawn students will appear here"}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* LIST ROWS */}
                      {paginated.map(([roll, data]) => (
                        <div
                          key={roll}
                          className="bg-white border p-3 rounded-lg flex justify-between items-center hover:bg-slate-50 transition mb-2"
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={selectedRows.includes(roll)}
                              aria-label={`Select ${roll}`}
                              onChange={() => {
                                if (selectedRows.includes(roll)) {
                                  setSelectedRows(
                                    selectedRows.filter((r) => r !== roll)
                                  );
                                } else {
                                  setSelectedRows([...selectedRows, roll]);
                                }
                              }}
                            />

                            <div>
                              <p className="font-semibold text-base">{studentsMap[roll]}</p>
                              <p className="text-xs text-slate-800">{roll}</p>
                              <p className="text-xs text-slate-400">{data.time}</p>
                            </div>
                          </div>

                          <button
                            className="text-red-600 text-xs hover:text-red-800 transition"
                            onClick={() => handleRemoveSelected("single", roll)}
                          >
                            Remove
                          </button>
                        </div>
                      ))}

                      {/* PAGINATION */}
                      <div className="flex justify-between items-center mt-3">
                        <button
                          className={`px-3 py-1 rounded transition ${
                            page === 1
                              ? "bg-slate-200 cursor-not-allowed"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                          disabled={page === 1}
                          onClick={() => setPage(page - 1)}
                        >
                          Previous
                        </button>

                        <span className="text-sm">
                          Page {page} / {totalPages}
                        </span>

                        <button
                          className={`px-3 py-1 rounded transition ${
                            page === totalPages
                              ? "bg-slate-200 cursor-not-allowed"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                          disabled={page === totalPages}
                          onClick={() => setPage(page + 1)}
                        >
                          Next
                        </button>
                      </div>
                    </>
                  )}
                </>
              );
            })()}

            {/* EXCEL DOWNLOAD */}
            {isAdmin && (
              <button
                onClick={() => exportExcel(listModalItem)}
                className="mt-4 w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 transition"
              >
                Download Excel
              </button>
            )}

            {/* CLOSE */}
            <div className="flex justify-end mt-4">
              <button
                className="px-4 py-2 bg-slate-200 rounded hover:bg-slate-300 transition"
                onClick={() => {
                  setListModalOpen(false);
                  setSelectedRows([]);
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 📌 REMOVE CONFIRM MODAL */}
      {/* ========================================================= */}
      {removeConfirmOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl max-w-[480px] w-full shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-lg font-semibold mb-3">Modify RSVP</h2>

            <p className="text-sm text-slate-700 mb-4">
              Remove selected student(s)?  
              {viewListType === "rsvp" && (
                <span className="font-semibold">  
                  &nbsp;You can move them to Withdraw or Delete completely.
                </span>
              )}
            </p>

            <div className="flex flex-col gap-2">
              {viewListType === "rsvp" && (
                <button
                  className="px-4 py-2 rounded bg-orange-500 text-white hover:bg-orange-600 transition"
                  onClick={() => applyRemoveAction("move")}
                >
                  Move to Withdraw
                </button>
              )}

              <button
                className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 transition"
                onClick={() => applyRemoveAction("delete")}
              >
                Delete
              </button>

              <button
                className="px-4 py-2 rounded bg-slate-200 hover:bg-slate-300 transition"
                onClick={() => setRemoveConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 📌 DELETE ANNOUNCEMENT MODAL */}
      {/* ========================================================= */}
      {deleteOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl max-w-[480px] w-full shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-lg font-semibold mb-3">Delete Announcement</h2>

            <p className="text-sm text-slate-600 mb-4">
              Are you sure you want to delete{" "}
              <strong>{deleteItem?.title}</strong>?
            </p>

            <div className="flex justify-end gap-2">
              <button
                className="px-4 py-2 rounded bg-slate-200 hover:bg-slate-300 transition"
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </button>

              <button
                className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 transition"
                onClick={() => {
                  handleConfirmDelete(deleteItem!);
                  setDeleteOpen(false);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 📌 PREVIEW MODAL */}
      {/* ========================================================= */}
      {previewOpen && previewItem && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl max-w-[480px] w-full shadow-xl max-h-[90%] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-semibold mb-2">{previewItem.title}</h2>

            {previewItem.eventDate && (
              <p className="text-sm text-slate-600 mb-2">
                Event:{" "}
                {new Date(previewItem.eventDate.toMillis()).toLocaleString()}
              </p>
            )}

            {previewItem.description && (
              <p className="text-sm mb-3">{previewItem.description}</p>
            )}

            {previewItem.rules && (
              <div className="text-sm text-slate-700 bg-slate-100 p-3 rounded mb-3">
                <strong>Rules:</strong>
                <br />
                {previewItem.rules}
              </div>
            )}

            {previewItem.viewLink &&
              Object.keys(previewItem.viewLink).length > 0 && (
                <div className="space-y-2 mb-4">
                  <strong className="text-sm">Links</strong>
                  {Object.entries(previewItem.viewLink).map(([label, url]) => (
                    <a
                      key={label}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-blue-600 underline text-sm hover:text-blue-800 transition"
                    >
                      {label}
                    </a>
                  ))}
                </div>
              )}

            <div className="flex justify-end mt-4">
              <button
                className="px-4 py-2 bg-slate-200 rounded hover:bg-slate-300 transition"
                onClick={() => setPreviewOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}