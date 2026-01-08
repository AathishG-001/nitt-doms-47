"use client";

import { useEffect, useState } from "react";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { db } from "@/firebase";
import { Card, CardContent } from "@/components/ui/card";
import { useRouter } from "next/navigation";

interface Form {
  id: string;
  title: string;
  description: string;
  identityMode: "mandatory" | "soft" | "anonymous";
}

export default function StudentFormsPage() {
  const [forms, setForms] = useState<Form[]>([]);
  const router = useRouter();

  useEffect(() => {
    const fetchForms = async () => {
      const q = query(
        collection(db, "forms"),
        where("isActive", "==", true),
        orderBy("createdAt", "desc")
      );

      const snap = await getDocs(q);
      setForms(
        snap.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Form, "id">),
        }))
      );
    };

    fetchForms();
  }, []);

  const identityLabel = (mode: Form["identityMode"]) => {
    if (mode === "mandatory") return "Identity Required";
    if (mode === "soft") return "Identity Hidden";
    return "Anonymous";
  };

  return (
    <div className="min-h-screen bg-[#e8ecec] p-6">
      <h1 className="text-2xl font-semibold mb-6">Feedback Forms</h1>

      <div className="grid gap-4 max-w-3xl">
        {forms.length === 0 && (
          <p className="text-gray-600">No active forms available.</p>
        )}

        {forms.map((form) => (
          <Card
            key={form.id}
            className="cursor-pointer hover:shadow-md"
            onClick={() =>
              router.push(`/student/students-voice/forms/fill/${form.id}`)
            }
          >
            <CardContent className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="font-medium text-lg">{form.title}</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    {form.description}
                  </p>
                </div>
                <span className="text-xs bg-gray-200 px-2 py-1 rounded">
                  {identityLabel(form.identityMode)}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
