'use client';
import { useEffect, useState } from 'react';
import { auth, db } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

interface UserProfile {
  name: string;
  rollNumber: string;
  dob: string;
  subjectTeams: string;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    const fetchProfile = async () => {
      setError('');
      try {
        const user = auth.currentUser;
        if (!user) {
          router.push('/login');
          return;
        }

        const roll = user.email?.split('@')[0];
        const docRef = doc(db, 'students', roll || '');
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        } else {
          setError('Profile data not found. Please contact admin.');
        }
      } catch (err) {
        console.error(err);
        setError('Failed to load profile. Try again later.');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [router]);

  if (loading) {
    return (
      <div className="flex h-screen justify-center items-center text-gray-600">
        <Loader2 className="animate-spin h-6 w-6 mr-2" /> Loading profile...
      </div>
    );
  }

  if (error) {
    return <p className="text-center text-red-600 mt-10">{error}</p>;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-lg p-8">
        <h1 className="text-3xl font-semibold mb-6 text-gray-800">Profile Details</h1>

        {profile && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm text-gray-500">Name</label>
              <p className="text-lg font-medium text-gray-800">{profile.name}</p>
            </div>

            <div>
              <label className="block text-sm text-gray-500">Roll Number</label>
              <p className="text-lg font-medium text-gray-800">{profile.rollNumber}</p>
            </div>

            <div>
              <label className="block text-sm text-gray-500">Date of Birth</label>
              <p className="text-lg font-medium text-gray-800">{profile.dob}</p>
            </div>

            <div>
              <label className="block text-sm text-gray-500">Subject Teams</label>
              <p className="text-lg font-medium text-gray-800">{profile.subjectTeams}</p>
            </div>

            <button
              onClick={() => router.push('/dashboard/profile/change-password')}
              className="mt-6 w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition"
            >
              Change Password
            </button>
          </div>
        )}
      </div>
    </div>
  );
}