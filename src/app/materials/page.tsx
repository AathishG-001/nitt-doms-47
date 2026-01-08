"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  DocumentData,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import { auth, db } from "@/firebase";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * Final Materials Page
 * ------------------------------------------------
 * - Uses collections:
 *   subjects (subjectCode docs)
 *   materials (subjectCode docs)
 * - Filters: trimester (1–6), major/minor from 3rd trimester onwards.
 * - Shows all subjects for the selected trimester, automatically grouped.
 * - Each material has type "file" or "link":
 *      type="file" → shows View + Download
 *      type="link" → shows only View
 */

type MaterialFile = {
  name: string;
  url: string;
  downloadUrl?: string;
  type: "file" | "link";
  uploadedAt?: string | number | null;
  uploadedBy?: string;
  units: number[];
  description?: string;
};


type SubjectMeta = {
  subjectCode: string;
  subjectName: string;
  trimester: number;
  isElective?: boolean;
  domain?: string;
};

const DOMAINS = [
  "Human Resource Management",
  "Marketing Management",
  "Financial Management",
  "Operations Management",
  "Business analysis and IT Consulting",
  "Business Analytics",
  "General Management",
];

export default function MaterialsPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [trimester, setTrimester] = useState(2);
  const [major, setMajor] = useState("");
  const [minor, setMinor] = useState("");
  const [subjectsMeta, setSubjectsMeta] = useState<SubjectMeta[]>([]);
  const [materialsMap, setMaterialsMap] = useState<Map<string, MaterialFile[]>>(new Map());
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
const [authReady, setAuthReady] = useState(false);
  // Auth guard
  useEffect(() => {
  const unsub = onAuthStateChanged(auth, (u) => {
    if (!u) {
      router.push("/login");
    } else {
      setAuthReady(true);
    }
  });

  return () => unsub();
}, [router]);


  // Helper: normalize uploadedAt
   const isNew = (uploadedAt: string | number | null | undefined): boolean => {
  if (!uploadedAt) return false;
  const millis =
    typeof uploadedAt === "number" ? uploadedAt : Date.parse(String(uploadedAt));
  if (isNaN(millis)) return false;

  const lastVisit = Number(localStorage.getItem("lastVisit") ?? 0);
  const now = Date.now();

  // Show as "NEW" if uploaded after last visit OR within last 24h
  return millis > lastVisit || now - millis < 1000 * 60 * 60 * 24;
};

  const formatUploadedAt = (uploadedAt: string | number | null | undefined) => {
    if (!uploadedAt) return "";
    const millis =
      typeof uploadedAt === "number" ? uploadedAt : Date.parse(String(uploadedAt));
    if (isNaN(millis)) return String(uploadedAt);
    return new Date(millis).toLocaleString("en-IN", { hour12: true });
  };

  // Fetch all data
    // update last visit timestamp after successful load
  useEffect(() => {
  if (!loading) {
    localStorage.setItem("lastVisit", String(Date.now()));
  }
}, [loading]);


  useEffect(() => {
  if (!authReady) return; // 🔥 BLOCK UNTIL AUTH IS READY

  let mounted = true;

  const fetchAll = async () => {
    setLoading(true);
    try {
      // 1️⃣ Fetch subjects
      const subsSnap = await getDocs(collection(db, "subjects"));

      const subjects: SubjectMeta[] = subsSnap.docs.map(
        (d: QueryDocumentSnapshot<DocumentData>) => {
          const data = d.data();
          return {
            subjectCode: d.id,
            subjectName: String(data.subjectName ?? d.id),
            trimester: Number(data.trimester ?? 0),
            isElective: Boolean(data.isElective ?? false),
            domain: String(data.domain ?? ""),
          };
        }
      );

      // 2️⃣ Fetch materials SUBCOLLECTION per subject
      const materials = new Map<string, MaterialFile[]>();

      await Promise.all(
        subjects.map(async (s) => {
          const filesSnap = await getDocs(
            collection(db, "materials", s.subjectCode, "files")
          );

          const files: MaterialFile[] = filesSnap.docs
            .filter(d => d.data().visible !== false)
            .map((d: QueryDocumentSnapshot<DocumentData>) => {
              const f = d.data();
              return {
  name: String(f.title ?? "Untitled"),
  url: String(f.viewUrl ?? ""),
  downloadUrl: f.downloadUrl ? String(f.downloadUrl) : undefined,
  type: f.type === "link" ? "link" : "file",

  // ✅ ADD THESE
  units: Array.isArray(f.units) ? f.units : [],
  uploadedBy: typeof f.uploadedBy === "string" ? f.uploadedBy : undefined,

  uploadedAt: f.uploadedAt?.toMillis?.() ?? null,
  description:
    typeof f.description === "string" ? f.description : undefined,
};

            });

          materials.set(s.subjectCode, files);
        })
      );

      if (!mounted) return;
      setSubjectsMeta(subjects);
      setMaterialsMap(materials);
      setError(null);
    } catch (e) {
      console.error(e);
      if (mounted) setError("Failed to load materials");
    } finally {
      if (mounted) setLoading(false);
    }
 };

  fetchAll();
  return () => {
    mounted = false;
  };
}, [authReady]);



  // Filter subjects
  const subjectsThisTrimester = subjectsMeta.filter((s) => s.trimester === trimester);
  const visibleSubjects =
    trimester >= 3
      ? subjectsThisTrimester.filter((s) => {
          if (!s.isElective) return true;
          if (major && s.domain === major) return true;
          if (minor && s.domain === minor) return true;
          if (!major && !minor) return true;
          return false;
        })
      : subjectsThisTrimester;

  if (loading) {
  return (
    <div className="min-h-screen bg-[#e8ecec]">
      {/* TOP BAR PLACEHOLDER */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="h-6 w-40 bg-gray-300 rounded animate-pulse" />
        </div>
      </div>

      {/* CONTENT SKELETON */}
      <div className="p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl shadow p-6 animate-pulse"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="h-5 w-1/3 bg-gray-300 rounded" />
                <div className="h-5 w-5 bg-gray-300 rounded-full opacity-60" />
              </div>

              <div className="h-4 w-1/2 bg-gray-200 rounded mb-4" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 2 }).map((__, j) => (
                  <div key={j} className="border rounded-xl p-4 space-y-3">
                    <div className="h-4 w-3/4 bg-gray-300 rounded" />
                    <div className="h-3 w-full bg-gray-200 rounded" />
                    <div className="flex justify-between items-center mt-4">
                      <div className="h-3 w-1/4 bg-gray-200 rounded" />
                      <div className="flex gap-2">
                        <div className="h-8 w-16 bg-gray-300 rounded" />
                        <div className="h-8 w-20 bg-gray-300 rounded" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

  return (
    <div className="min-h-screen flex flex-col bg-[#e8ecec] text-gray-900">
      {/* Header */}
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="text-xl font-bold">Materials</div>
          <button
            onClick={() => router.push("/dashboard")}
            className="px-3 py-1 rounded-md border bg-white text-sm shadow-sm"
          >
            Back
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full">
        {/* Filters */}
        <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="trim" className="block text-sm font-semibold mb-1">
              Trimester
            </label>
            <select
              id="trim"
              aria-label="Trimester select"
              value={trimester}
              onChange={(e) => {
                setTrimester(Number(e.target.value));
                setMajor("");
                setMinor("");
                setExpandedSubject(null);
              }}
              className="w-full border px-3 py-2 rounded-md bg-white"
            >
              {[1, 2, 3, 4, 5, 6].map((t) => (
                <option key={t} value={t}>
                  Trimester {t}
                </option>
              ))}
            </select>
          </div>

          {trimester >= 3 ? (
            <>
              <div>
                <label htmlFor="major" className="block text-sm font-semibold mb-1">
                  Major (filter)
                </label>
                <select
                  id="major"
                  aria-label="Major filter"
                  value={major}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMajor(val);
                    if (val && val === minor) setMinor("");
                  }}
                  className="w-full border px-3 py-2 rounded-md bg-white"
                >
                  <option value="">All majors</option>
                  {DOMAINS.filter((d) => d !== minor).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="minor" className="block text-sm font-semibold mb-1">
                  Minor (filter)
                </label>
                <select
                  id="minor"
                  aria-label="Minor filter"
                  value={minor}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMinor(val);
                    if (val && val === major) setMajor("");
                  }}
                  className="w-full border px-3 py-2 rounded-md bg-white"
                >
                  <option value="">All minors</option>
                  {DOMAINS.filter((d) => d !== major).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div />
              <div />
            </>
          )}
        </div>

        {error && <div className="text-red-600 mb-4">{error}</div>}

        {visibleSubjects.length === 0 ? (
          <div className="text-center text-gray-600 py-10 bg-white rounded-2xl shadow">
            Materials will be uploaded soon.
          </div>
        ) : (
          visibleSubjects.map((s) => {
            const files = materialsMap.get(s.subjectCode) ?? [];
            return (
              <section
                key={s.subjectCode}
                className="mb-6 bg-white rounded-2xl shadow overflow-hidden"
              >
                <button
  onClick={() =>
    setExpandedSubject(
      expandedSubject === s.subjectCode ? null : s.subjectCode
    )
  }
  aria-expanded={
    expandedSubject === s.subjectCode ? "true" : "false"
  }
  className="w-full flex items-center justify-between px-6 py-4 text-left"
>

                  <div>
                    <div className="text-lg font-semibold">{s.subjectName}</div>
                    <div className="text-sm text-gray-500">
                      {s.subjectCode} • Trimester {s.trimester}{" "}
                      {s.isElective ? `• ${s.domain}` : "• Core"}
                    </div>
                  </div>
                  {expandedSubject === s.subjectCode ? <ChevronUp /> : <ChevronDown />}
                </button>

                {expandedSubject === s.subjectCode && (
                  <div className="p-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4">
                    {files.length === 0 ? (
                      <div className="text-gray-600 p-4 bg-gray-50 rounded">
                        No materials uploaded for this subject yet.
                      </div>
                    ) : (
                      files.map((file, i) => (
                        <div
                          key={i}
                          className="bg-white border rounded-xl p-4 flex flex-col justify-between hover:shadow-lg transition-shadow"
                        >
                          <div>
                            <div className="text-lg font-semibold">{file.name}</div>
                            {file.description && (
                              <div className="text-sm text-gray-600 mt-1">{file.description}</div>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 mt-1 space-y-0.5">
  {file.units.length > 0 && (
    <div>Units: {file.units.join(", ")}</div>
  )}
  {file.uploadedBy && (
    <div>Uploaded by {file.uploadedBy}</div>
  )}
</div>


                          <div className="mt-4 flex items-center justify-between">
                            <div className="text-xs text-gray-400">
                              {file.uploadedAt ? formatUploadedAt(file.uploadedAt) : ""}
                            </div>
                            <div className="flex gap-2 items-center">
                              {isNew(file.uploadedAt) && (
                                <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                                  NEW
                                </span>
                              )}
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-sm"
                              >
                                View
                              </a>
                              {file.type === "file" && (
                                <a
                                  href={file.downloadUrl ?? file.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download
                                  className="px-3 py-1.5 rounded-md bg-green-600 text-white text-sm"
                                >
                                  Download
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>

      <footer className="bg-white border-t py-3 text-center text-sm text-gray-600 mt-auto">
        © {new Date().getFullYear()} NITT DoMS Batch 47 Portal. All rights reserved.
      </footer>
    </div>
  );
}
