"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  collection,
  query,
  where,
  orderBy,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  getDocs,
} from "firebase/firestore";
import { db } from "@/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowUp, ArrowDown, Trash2, Plus, X } from "lucide-react";
import { toast } from "sonner";

/* ================= TYPES ================= */

interface Question {
  id: string;
  text: string;
  type: "text" | "mcq";
  options: string[];
  order: number;
  isActive: boolean;
}

/* ================= COMPONENT ================= */

export default function AdminQuestionBuilder({ formId }: { formId: string }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [newText, setNewText] = useState("");
  const [newType, setNewType] = useState<"text" | "mcq">("text");

  /* ========== LOAD ========== */

  const loadQuestions = useCallback(async () => {
    const snap = await getDocs(
      query(
        collection(db, "formQuestions"),
        where("formId", "==", formId),
        where("isActive", "==", true),
        orderBy("order")
      )
    );

    setQuestions(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Question, "id">),
      }))
    );
  }, [formId]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  /* ========== CREATE QUESTION ========== */

  async function addQuestion() {
    if (!newText.trim()) return;

    await addDoc(collection(db, "formQuestions"), {
      formId,
      text: newText.trim(),
      type: newType,
      options: newType === "mcq" ? ["Option 1"] : [],
      order: questions.length,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    setNewText("");
    setNewType("text");
    loadQuestions();
  }

  /* ========== UPDATE QUESTION ========== */

  async function updateQuestion(id: string, payload: Partial<Question>) {
    await updateDoc(doc(db, "formQuestions", id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    loadQuestions();
  }

  /* ========== OPTION HANDLERS ========== */

  function updateOption(q: Question, idx: number, value: string) {
    const opts = [...q.options];
    opts[idx] = value;
    updateQuestion(q.id, { options: opts });
  }

  function addOption(q: Question) {
    updateQuestion(q.id, { options: [...q.options, ""] });
  }

  function removeOption(q: Question, idx: number) {
    const opts = q.options.filter((_, i) => i !== idx);
    updateQuestion(q.id, { options: opts });
  }

  /* ========== REORDER ========== */

  async function swap(i: number, j: number) {
    if (j < 0 || j >= questions.length) return;

    await updateDoc(doc(db, "formQuestions", questions[i].id), { order: j });
    await updateDoc(doc(db, "formQuestions", questions[j].id), { order: i });
    loadQuestions();
  }

  /* ========== ARCHIVE ========== */

  async function archiveQuestion(id: string) {
    await updateDoc(doc(db, "formQuestions", id), {
      isActive: false,
      updatedAt: serverTimestamp(),
    });
    toast.success("Question archived");
    loadQuestions();
  }

  /* ================= UI ================= */

  return (
    <div className="space-y-6">

      {/* CREATE */}
      <div className="bg-white p-4 rounded border space-y-3">
        <Input
          placeholder="Question"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
        />

        <select
          aria-label="Question type"
          className="border p-2 rounded w-full"
          value={newType}
          onChange={(e) => setNewType(e.target.value as any)}
        >
          <option value="text">Paragraph</option>
          <option value="mcq">Multiple choice</option>
        </select>

        <Button onClick={addQuestion}>Add question</Button>
      </div>

      {/* QUESTIONS */}
      {questions.map((q, i) => (
        <div key={q.id} className="bg-white p-4 rounded border space-y-3">

          <Input
            value={q.text}
            onChange={(e) =>
              updateQuestion(q.id, { text: e.target.value })
            }
          />

          <select
            aria-label="Question type"
            className="border p-2 rounded w-full"
            value={q.type}
            onChange={(e) =>
              updateQuestion(q.id, {
                type: e.target.value as any,
                options: [],
              })
            }
          >
            <option value="text">Paragraph</option>
            <option value="mcq">Multiple choice</option>
          </select>

          {/* MCQ OPTIONS */}
          {q.type === "mcq" && (
            <div className="space-y-2">
              {q.options.map((opt, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input
                    placeholder={`Option ${idx + 1}`}
                    value={opt}
                    onChange={(e) =>
                      updateOption(q, idx, e.target.value)
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => removeOption(q, idx)}
                  >
                    <X />
                  </Button>
                </div>
              ))}

              <Button
                variant="outline"
                size="sm"
                onClick={() => addOption(q)}
                className="flex gap-1"
              >
                <Plus className="w-4 h-4" /> Add option
              </Button>
            </div>
          )}

          <div className="flex justify-between">
            <div className="flex gap-2">
              <Button size="icon" variant="ghost" onClick={() => swap(i, i - 1)}>
                <ArrowUp />
              </Button>
              <Button size="icon" variant="ghost" onClick={() => swap(i, i + 1)}>
                <ArrowDown />
              </Button>
            </div>

            <Button
              size="icon"
              variant="destructive"
              onClick={() => archiveQuestion(q.id)}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
