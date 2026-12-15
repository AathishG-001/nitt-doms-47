"use client";

/* ============================================================================
   ADMIN — STUDENT POLLS
   Inspired by Assignments Admin Page (same UX philosophy)
============================================================================ */

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "@/firebase";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

/* ================= TYPES ================= */

type Poll = {
  id: string;
  title: string;
  options: string[];
  multiple: boolean;
  isActive: boolean;
  showPublicResults: boolean;
  counts: Record<string, number>;
};

/* ================= PAGE ================= */

export default function AdminPollsPage() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);

  const [panelOpen, setPanelOpen] = useState(false);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [current, setCurrent] = useState<Poll | null>(null);

  const [title, setTitle] = useState("");
  const [options, setOptions] = useState<string[]>([""]);
  const [multiple, setMultiple] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [showPublicResults, setShowPublicResults] = useState(false);

  /* ================= LOAD POLLS ================= */

  useEffect(() => {
    const q = query(collection(db, "polls"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, snap => {
      const list: Poll[] = snap.docs.map(d => ({
        id: d.id,
        title: d.data().title,
        options: d.data().options || [],
        multiple: !!d.data().multiple,
        isActive: !!d.data().isActive,
        showPublicResults: !!d.data().showPublicResults,
        counts: d.data().counts || {},
      }));
      setPolls(list);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  /* ================= HELPERS ================= */

  const resetForm = () => {
    setTitle("");
    setOptions([""]);
    setMultiple(false);
    setIsActive(true);
    setShowPublicResults(false);
  };

  const openCreate = () => {
    resetForm();
    setMode("create");
    setCurrent(null);
    setPanelOpen(true);
  };

  const openEdit = (poll: Poll) => {
    setMode("edit");
    setCurrent(poll);
    setTitle(poll.title);
    setOptions(poll.options);
    setMultiple(poll.multiple);
    setIsActive(poll.isActive);
    setShowPublicResults(poll.showPublicResults);
    setPanelOpen(true);
  };

  /* ================= SAVE ================= */

  const savePoll = async () => {
    if (!title.trim()) {
      toast("Title required");
      return;
    }

    const cleanOptions = options.map(o => o.trim()).filter(Boolean);
    if (cleanOptions.length < 2) {
      toast("At least 2 options required");
      return;
    }

    if (mode === "create") {
      const ref = doc(collection(db, "polls"));
      await setDoc(ref, {
        title: title.trim(),
        options: cleanOptions,
        multiple,
        isActive,
        showPublicResults,
        counts: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast("Poll created");
    } else if (current) {
      await updateDoc(doc(db, "polls", current.id), {
        title: title.trim(),
        options: cleanOptions,
        multiple,
        isActive,
        showPublicResults,
        updatedAt: serverTimestamp(),
      });
      toast("Poll updated");
    }

    setPanelOpen(false);
  };

  /* ================= DELETE ================= */

  const deletePoll = async (poll: Poll) => {
    if (!confirm(`Delete poll "${poll.title}"?`)) return;
    await deleteDoc(doc(db, "polls", poll.id));
    toast("Poll deleted");
  };

  /* ================= RENDER ================= */

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading polls…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">

        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">Admin — Polls</h1>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4 mr-2" /> New Poll
          </Button>
        </div>

        <div className="space-y-4">
          {polls.map(poll => (
            <div
              key={poll.id}
              className="bg-white p-4 rounded-lg shadow flex flex-col gap-3"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="font-semibold">{poll.title}</h2>
                  <p className="text-xs text-gray-500">
                    {poll.isActive ? "Active" : "Inactive"} ·{" "}
                    {poll.multiple ? "Multiple choice" : "Single choice"}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(poll)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600"
                    onClick={() => deletePoll(poll)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <ul className="text-sm text-gray-700">
                {poll.options.map((opt, i) => (
                  <li key={i} className="flex justify-between">
                    <span>{opt}</span>
                    <span>{poll.counts?.[i] || 0}</span>
                  </li>
                ))}
              </ul>

              <div className="text-xs text-gray-500">
                Public results: {poll.showPublicResults ? "ON" : "OFF"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PANEL */}
      <Dialog open={panelOpen} onOpenChange={setPanelOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {mode === "create" ? "Create Poll" : "Edit Poll"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              placeholder="Poll title"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />

            {options.map((opt, idx) => (
              <div key={idx} className="flex gap-2">
                <Input
                  value={opt}
                  placeholder={`Option ${idx + 1}`}
                  onChange={e => {
                    const copy = [...options];
                    copy[idx] = e.target.value;
                    setOptions(copy);
                  }}
                />
                <Button
                  variant="outline"
                  onClick={() =>
                    setOptions(options.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}

            <Button
              variant="outline"
              onClick={() => setOptions([...options, ""])}
            >
              + Add Option
            </Button>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={multiple}
                onChange={e => setMultiple(e.target.checked)}
              />
              Multiple selection allowed
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                onChange={e => setIsActive(e.target.checked)}
              />
              Poll active
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={showPublicResults}
                onChange={e => setShowPublicResults(e.target.checked)}
              />
              Show results to students
            </label>

            <Button onClick={savePoll} className="w-full">
              {mode === "create" ? "Create Poll" : "Save Changes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
