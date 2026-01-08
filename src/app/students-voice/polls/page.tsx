"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  query,
  where,
  QueryDocumentSnapshot,
  DocumentData,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";
import { auth, db } from "@/firebase";

type Poll = {
  id: string;
  title: string;
  options: string[];
  uploadedAt?: number | null;
};

export default function StudentPollsPage() {
  const router = useRouter();

  const [authReady, setAuthReady] = useState(false);
  const [roll, setRoll] = useState<string | null>(null);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);

  /* ================= AUTH ================= */

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.push("/login");
      } else {
        const r = user.email?.split("@")[0] ?? null;
        setRoll(r);
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [router]);

  /* ================= LOAD POLLS ================= */

  const fetchPolls = async () => {
    try {
      setLoading(true);

      const q = query(
        collection(db, "polls"),
        where("isActive", "==", true)
      );

      const snap = await getDocs(q);

      const list: Poll[] = snap.docs.map(
        (d: QueryDocumentSnapshot<DocumentData>) => {
          const data = d.data();

          return {
            id: d.id,
            title: String(data.title ?? "Untitled Poll"),
            options: Array.isArray(data.options) ? data.options : [],
            uploadedAt: data.createdAt instanceof Timestamp
              ? data.createdAt.toMillis()
              : null
          };
        }
      );

      setPolls(list);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Failed to load polls");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    fetchPolls();
  }, [authReady]);

  /* ================= VOTE WRITE ================= */
const submitVote = async (pollId: string) => {
  if (!roll) return;

  const optionIndex = selected.get(pollId);
  if (typeof optionIndex !== "number") return;

  const voteId = `${pollId}_${roll}`;

  try {
    await setDoc(doc(db, "pollVotes", voteId), {
      pollId,
      optionIndex,
      votedAt: serverTimestamp()
    });

    localStorage.setItem(`vote_${pollId}`, "1");
    setError(null);
  } catch (err) {
    console.error(err);
    setError("Vote submission failed");   // this line shows the red text
  }
};


  /* ================= UI ================= */

  if (loading) {
    return (
      <div className="p-6 text-gray-700">
        Loading polls…
      </div>
    );
  }

  if (polls.length === 0) {
    return (
      <div className="p-6 text-gray-700">
        No active polls.
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">

      {/* 🔥 MARKER POSITION FIXED */}

      <h1 className="text-2xl font-bold">
        Polls
      </h1>

      {error && (
        <div className="text-red-600">
          {error}
        </div>
      )}

      {polls.map((poll) => {

        const voted = localStorage.getItem(`vote_${poll.id}`) != null;

        return (
          <div
            key={poll.id}
            className="bg-white rounded-xl shadow p-5 space-y-3"
          >

            <div className="font-semibold">
              {poll.title}
            </div>

            <div className="space-y-2">
              {poll.options.map((opt, i) => (
                <label
                  key={i}
                  className="flex items-center gap-3 p-3 border rounded cursor-pointer"
                >
                  <input
                    type="radio"
                    name={poll.id}
                    disabled={voted}
                    checked={selected.get(poll.id) === i}
                    onChange={() =>
                      setSelected(prev =>
                        new Map(prev).set(poll.id, i)
                      )
                    }
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>

            <button
              disabled={voted || !selected.has(poll.id)}
              onClick={() => submitVote(poll.id)}
              className="mt-2 px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
            >
              Submit Vote
            </button>

            {voted && (
              <div className="text-sm text-green-600">
                You have already voted.
              </div>
            )}

          </div>
        );
      })}

    </div>
  );
}
