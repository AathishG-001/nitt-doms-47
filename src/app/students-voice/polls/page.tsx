"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from "firebase/firestore";
import { auth, db } from "@/firebase";

/* ================= TYPES ================= */

type Poll = {
  id: string;
  title: string;
  options: string[];
  multiple: boolean;
  counts?: Record<number, number>;
};

/* ================= PAGE ================= */

export default function StudentPollsPage() {
  const router = useRouter();

  const [authReady, setAuthReady] = useState(false);
  const [roll, setRoll] = useState<string | null>(null);

  const [polls, setPolls] = useState<Poll[]>([]);
  const [selected, setSelected] = useState<Map<string, number[]>>(new Map());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  /* ================= AUTH ================= */

  useEffect(() => {
    return onAuthStateChanged(auth, user => {
      if (!user) {
        router.push("/login");
      } else {
        setRoll(user.email?.split("@")[0] ?? null);
        setAuthReady(true);
      }
    });
  }, [router]);

  /* ================= LOAD ACTIVE POLLS (REALTIME) ================= */

  useEffect(() => {
    if (!authReady) return;

    const q = query(
      collection(db, "polls"),
      where("isActive", "==", true)
    );

    const unsub = onSnapshot(
      q,
      snap => {
        const list: Poll[] = snap.docs.map(d => ({
          id: d.id,
          title: d.data().title ?? "Untitled Poll",
          options: Array.isArray(d.data().options) ? d.data().options : [],
          multiple: !!d.data().multiple,
          counts: d.data().counts || {}
        }));

        setPolls(list);
        setLoading(false);
        setError(null);
      },
      err => {
        console.error(err);
        setError("Unable to load polls.");
        setLoading(false);
      }
    );

    return () => unsub();
  }, [authReady]);

  /* ================= OPTION TOGGLE ================= */

  const toggleOption = (poll: Poll, index: number) => {
    setSelected(prev => {
      const map = new Map(prev);
      const current = map.get(poll.id) || [];

      if (poll.multiple) {
        map.set(
          poll.id,
          current.includes(index)
            ? current.filter(i => i !== index)
            : [...current, index]
        );
      } else {
        map.set(poll.id, [index]);
      }

      return map;
    });
  };

  /* ================= SUBMIT / CHANGE VOTE ================= */

  const submitVote = async (poll: Poll) => {
    setError(null);
    setSuccess(null);

    if (!authReady || !auth.currentUser || !roll) {
      setError("Authentication not ready. Please wait.");
      return;
    }

    const choices = selected.get(poll.id);
    if (!choices || choices.length === 0) return;

    const pollRef = doc(db, "polls", poll.id);
    const voteRef = doc(db, "pollVotes", `${poll.id}_${roll}`);

    try {
      await runTransaction(db, async tx => {
        const pollSnap = await tx.get(pollRef);
        if (!pollSnap.exists()) return;

        const counts: Record<number, number> = {
          ...(pollSnap.data().counts || {})
        };

        choices.forEach(i => {
          counts[i] = (counts[i] || 0) + 1;
        });

        tx.update(pollRef, { counts });

        tx.set(
          voteRef,
          {
            pollId: poll.id,
            roll,
            optionIndexes: choices,
            votedAt: serverTimestamp()
          },
          { merge: true }
        );
      });

      setSuccess("Your vote has been recorded.");
    } catch (e) {
      console.error(e);
      setError("Vote submission failed.");
    }
  };

  /* ================= UI ================= */

  if (!authReady || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#e8ecec] text-gray-600">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#e8ecec] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">

        <h1 className="text-2xl font-semibold text-gray-800">
          Student Polls
        </h1>

        {error && (
          <div className="bg-red-100 text-red-700 p-3 rounded">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-100 text-green-700 p-3 rounded">
            {success}
          </div>
        )}

        {polls.map(poll => (
          <div
            key={poll.id}
            className="bg-white rounded-xl shadow-sm p-5 space-y-4"
          >
            <div className="font-medium text-gray-900">
              {poll.title}
            </div>

            {poll.options.map((opt, i) => (
              <label
                key={i}
                className="flex items-center gap-3 p-2 border rounded-md bg-gray-50"
              >
                <input
                  type={poll.multiple ? "checkbox" : "radio"}
                  checked={(selected.get(poll.id) || []).includes(i)}
                  onChange={() => toggleOption(poll, i)}
                />
                <span>{opt}</span>
                <span className="ml-auto text-sm text-gray-500">
                  {poll.counts?.[i] || 0}
                </span>
              </label>
            ))}

            <button
              disabled={!selected.get(poll.id)?.length}
              onClick={() => submitVote(poll)}
              className="px-4 py-2 bg-blue-600 text-white rounded-md disabled:opacity-50"
            >
              Submit Vote
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
