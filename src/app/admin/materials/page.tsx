"use client";

/* =============================================================================
   IMPORTS
============================================================================= */

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  addDoc,
  deleteDoc,
  orderBy,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  query,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/firebase";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import {
  Trash2,
  Pencil,
  Loader2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
} from "lucide-react";

/* =============================================================================
   TYPES
============================================================================= */

type MaterialType = "ppt" | "pdf" | "docx" | "xlsx" | "link";

interface Subject {
  subjectCode: string;
  subjectName: string;
  trimester: number;
  isElective: boolean;
}

interface MaterialFile {
  id: string;
  title: string;
  units: number[];
  type: MaterialType;
  viewUrl: string;
  downloadUrl?: string;
  description?: string;
  visible: boolean;
  order: number;
}

interface SubjectDoc {
  subjectName: string;
  trimester: number | string;
  isElective?: boolean;
}

/* =============================================================================
   DOWNLOAD URL HELPER
============================================================================= */

function autoDownloadUrl(viewUrl?: string, type?: MaterialType): string {
  if (!viewUrl || type === "link") return "";

  if (viewUrl.includes("drive.google.com/file/d/")) {
    const id = viewUrl.match(/\/d\/([^/]+)/)?.[1];
    if (id) return `https://drive.google.com/uc?export=download&id=${id}`;
  }

  if (viewUrl.includes("docs.google.com/presentation/d/")) {
    const id = viewUrl.match(/\/d\/([^/]+)/)?.[1];
    if (id) return `https://docs.google.com/presentation/d/${id}/export/pptx`;
  }

  if (viewUrl.includes("docs.google.com/document/d/")) {
    const id = viewUrl.match(/\/d\/([^/]+)/)?.[1];
    if (id) return `https://docs.google.com/document/d/${id}/export/pdf`;
  }

  if (viewUrl.includes("docs.google.com/spreadsheets/d/")) {
    const id = viewUrl.match(/\/d\/([^/]+)/)?.[1];
    if (id) return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
  }

  return "";
}

/* =============================================================================
   MAIN COMPONENT
============================================================================= */

export default function AdminMaterialsPage() {
  const { adminName } = useAdmin();

  /* ---------------- FILTERS ---------------- */

  const [trimester, setTrimester] = useState(2);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);

  /* ---------------- MATERIALS ---------------- */

  const [materials, setMaterials] = useState<MaterialFile[]>([]);

  /* ---------------- FORM ---------------- */

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [viewUrl, setViewUrl] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<MaterialType>("ppt");
  const [units, setUnits] = useState<number[]>([]);

  /* ---------------- DELETE ---------------- */

  const [deleteTarget, setDeleteTarget] = useState<MaterialFile | null>(null);
  const [deleting, setDeleting] = useState(false);

  /* =============================================================================
     LOAD SUBJECTS
============================================================================= */

  useEffect(() => {
    (async () => {
      const snap = await getDocs(collection(db, "subjects"));
      const list: Subject[] = snap.docs
        .map((d) => {
          const data = d.data() as SubjectDoc;
          return {
            subjectCode: d.id,
            subjectName: data.subjectName,
            trimester: Number(data.trimester),
            isElective: Boolean(data.isElective),
          };
        })
        .filter((s) => s.trimester === trimester);

      setSubjects(list);
      setSelectedSubject(null);
      setMaterials([]);
    })();
  }, [trimester]);

  const coreSubjects = subjects.filter((s) => !s.isElective);
  const electiveSubjects = subjects.filter((s) => s.isElective);

  /* =============================================================================
     LOAD MATERIALS
============================================================================= */

  useEffect(() => {
    if (!selectedSubject) return;

    const q = query(
      collection(db, "materials", selectedSubject.subjectCode, "files"),
      orderBy("order")
    );

    return onSnapshot(q, (snap) => {
      const list: MaterialFile[] = snap.docs.map((d) => {
        const data = d.data() as Partial<MaterialFile>;
        return {
          id: d.id,
          title: data.title ?? "",
          units: Array.isArray(data.units) ? data.units : [],
          type: (data.type ?? "ppt") as MaterialType,
          viewUrl: data.viewUrl ?? "",
          downloadUrl: data.downloadUrl ?? "",
          description: data.description ?? "",
          visible: data.visible ?? true,
          order: data.order ?? 0,
        };
      });
      setMaterials(list);
    });
  }, [selectedSubject]);

  /* =============================================================================
     FORM HELPERS
============================================================================= */

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setViewUrl("");
    setDownloadUrl("");
    setDescription("");
    setType("ppt");
    setUnits([]);
  }

  async function submitMaterial() {
    if (!selectedSubject || !title || !viewUrl || units.length === 0) {
      toast.error("Title, Units and View URL are required");
      return;
    }

    const payload = {
      title,
      units,
      type,
      viewUrl,
      downloadUrl: downloadUrl || autoDownloadUrl(viewUrl, type),
      description,
      editedBy: adminName,
      updatedAt: serverTimestamp(),
    };

    if (editingId) {
      await updateDoc(
        doc(db, "materials", selectedSubject.subjectCode, "files", editingId),
        payload
      );
      toast.success("Material updated");
    } else {
      await setDoc(
        doc(db, "materials", selectedSubject.subjectCode),
        { subjectCode: selectedSubject.subjectCode },
        { merge: true }
      );

      await addDoc(
        collection(db, "materials", selectedSubject.subjectCode, "files"),
        {
          ...payload,
          visible: true,
          order: materials.length,
          uploadedBy: adminName,
          uploadedAt: serverTimestamp(),
        }
      );
      toast.success("Material created");
    }

    resetForm();
  }

  /* =============================================================================
     VISIBILITY + ORDER
============================================================================= */

  async function toggleVisibility(m: MaterialFile) {
    if (!selectedSubject) return;
    await updateDoc(
      doc(db, "materials", selectedSubject.subjectCode, "files", m.id),
      {
        visible: !m.visible,
        updatedAt: serverTimestamp(),
      }
    );
  }

  async function reorder(list: MaterialFile[]) {
    if (!selectedSubject) return;
    const batch = writeBatch(db);
    list.forEach((m, i) => {
      batch.update(
        doc(db, "materials", selectedSubject.subjectCode, "files", m.id),
        { order: i }
      );
    });
    await batch.commit();
  }

  function moveUp(i: number) {
    if (i === 0) return;
    const list = [...materials];
    [list[i - 1], list[i]] = [list[i], list[i - 1]];
    setMaterials(list);
    reorder(list);
  }

  function moveDown(i: number) {
    if (i === materials.length - 1) return;
    const list = [...materials];
    [list[i], list[i + 1]] = [list[i + 1], list[i]];
    setMaterials(list);
    reorder(list);
  }

  /* =============================================================================
     DELETE
============================================================================= */

  async function confirmDelete() {
    if (!deleteTarget || !selectedSubject) return;
    setDeleting(true);

    await deleteDoc(
      doc(db, "materials", selectedSubject.subjectCode, "files", deleteTarget.id)
    );

    setDeleting(false);
    setDeleteTarget(null);
    toast.success("Material deleted");
  }

  /* =============================================================================
     RENDER
============================================================================= */

  return (
    <div className="min-h-screen bg-gray-50">

      {/* TOP BAR */}
      <header className="sticky top-0 z-40 bg-white border-b shadow-sm">
        <div className="flex items-center justify-between px-6 py-3">
          <h1 className="text-xl font-bold">Admin — Materials</h1>
          <Button variant="outline" onClick={() => (window.location.href = "/admin")}>
            Back
          </Button>
        </div>
      </header>

      <main className="p-6 max-w-3xl mx-auto space-y-6">

        {/* TRIMESTER */}
        <div className="bg-white p-4 rounded shadow space-y-2">
          <label className="text-sm font-medium">Trimester</label>
          <select
  id="trimester"
  aria-label="Trimester selection"
  className="border p-2 rounded w-full"
  value={trimester}
  onChange={(e) => setTrimester(Number(e.target.value))}
>

            {[1, 2, 3, 4, 5, 6].map((t) => (
              <option key={t} value={t}>Trimester {t}</option>
            ))}
          </select>
        </div>

        {/* CORE SUBJECTS */}
        {coreSubjects.length > 0 && (
          <div className="bg-white p-4 rounded shadow space-y-2">
            <h2 className="font-semibold">Core Subjects</h2>
            <select
  id="subject"
  aria-label="Subject selection"
  className="border p-2 rounded w-full"
  value={selectedSubject?.subjectCode ?? ""}
  onChange={(e) =>
    setSelectedSubject(
      subjects.find(s => s.subjectCode === e.target.value) ?? null
    )
  }
>

              <option value="">Select core subject</option>
              {coreSubjects.map((s) => (
                <option key={s.subjectCode} value={s.subjectCode}>
                  {s.subjectCode} — {s.subjectName}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* ELECTIVE SUBJECTS */}
        {electiveSubjects.length > 0 && (
          <div className="bg-white p-4 rounded shadow space-y-2">
            <h2 className="font-semibold">Elective Subjects</h2>
            <select
  aria-label="Elective subject selection"
  className="border p-2 rounded w-full"
  value={selectedSubject?.subjectCode ?? ""}
  onChange={(e) =>
    setSelectedSubject(
      subjects.find(s => s.subjectCode === e.target.value) ?? null
    )
  }
>
  <option value="">Select elective subject</option>
  {electiveSubjects.map((s) => (
    <option key={s.subjectCode} value={s.subjectCode}>
      {s.subjectCode} — {s.subjectName}
    </option>
  ))}
</select>

          </div>
        )}

        {/* CREATE / EDIT */}
        {selectedSubject && (
          <div className="bg-white p-4 rounded shadow space-y-3">
            <h2 className="font-semibold">
              {editingId ? "Edit Material" : "Create Material"}
            </h2>

            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input placeholder="View URL" value={viewUrl} onChange={(e) => setViewUrl(e.target.value)} />
            <Input placeholder="Download URL (optional)" value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} />
            <Textarea placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />

            <select
  id="material-type"
  aria-label="Material file type"
  title="Material file type"
  className="border p-2 rounded w-full"
  value={type}
  onChange={(e) => setType(e.target.value as MaterialType)}
>
  <option value="ppt">PPT</option>
  <option value="pdf">PDF</option>
  <option value="docx">DOCX</option>
  <option value="xlsx">XLSX</option>
  <option value="link">External Link</option>
</select>


            <div className="flex gap-2 flex-wrap">
              {[1, 2, 3, 4, 5].map((u) => (
                <Button
                  key={u}
                  size="sm"
                  variant={units.includes(u) ? "default" : "outline"}
                  onClick={() =>
                    setUnits(units.includes(u) ? units.filter((x) => x !== u) : [...units, u])
                  }
                >
                  Unit {u}
                </Button>
              ))}
            </div>

            <div className="flex gap-2">
              <Button onClick={submitMaterial}>
                {editingId ? "Update" : "Create"}
              </Button>
              {editingId && (
                <Button variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        )}

        {/* MATERIAL LIST */}
        {selectedSubject && materials.map((m, i) => (
          <div key={m.id} className="bg-white p-4 rounded shadow space-y-2">
            <div className="flex justify-between">
              <div>
                <div className="font-semibold">{m.title}</div>
                <div className="text-xs text-gray-500">
                  Units: {m.units.join(", ")} • {m.type.toUpperCase()}
                </div>
              </div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => moveUp(i)}><ArrowUp /></Button>
                <Button size="icon" variant="ghost" onClick={() => moveDown(i)}><ArrowDown /></Button>
              </div>
            </div>

            <div className="flex gap-3 text-sm">
              <a href={m.viewUrl} target="_blank" className="text-blue-600">View</a>
              {m.type !== "link" && m.downloadUrl && (
                <a href={m.downloadUrl} className="text-green-600">Download</a>
              )}
            </div>

            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => toggleVisibility(m)}>
                {m.visible ? <Eye className="w-4 h-4 mr-1" /> : <EyeOff className="w-4 h-4 mr-1" />}
                {m.visible ? "Visible" : "Hidden"}
              </Button>

              <Button size="sm" variant="outline" onClick={() => {
                setEditingId(m.id);
                setTitle(m.title);
                setViewUrl(m.viewUrl);
                setDownloadUrl(m.downloadUrl ?? "");
                setDescription(m.description ?? "");
                setType(m.type);
                setUnits(m.units);
              }}>
                <Pencil className="w-4 h-4 mr-1" /> Edit
              </Button>

              <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(m)}>
                <Trash2 className="w-4 h-4 mr-1" /> Delete
              </Button>
            </div>
          </div>
        ))}

      </main>

      {/* DELETE CONFIRM */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Material?</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? <Loader2 className="animate-spin" /> : "Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
