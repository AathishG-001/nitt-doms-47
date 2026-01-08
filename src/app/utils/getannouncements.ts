import { collection, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";

export async function getAnnouncements() {
  const querySnapshot = await getDocs(collection(db, "announcements"));
  const announcements = querySnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  return announcements;
}
