"use client"
import { useRouter } from "next/navigation";

export default function SchedulePage() 
{
    const router = useRouter();
    
    return (
        <div className="min-h-screen bg-gray-100 flex flex-col items-center p-6">
            <div className="w-full flex justify-between items-center mb-4">
                <h1 className="text-2xl font-bold text-gray-800">Class Schedule</h1>
                <button 
                    onClick={() => router.push('/dashboard')}
                    className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg shadow hover:bg-blue-700 transition-colors"
                >
                    Back to Home
                </button>
            </div>
            <iframe
                src="https://docs.google.com/spreadsheets/d/1TxwJPF_73aerryAakf5t2_yl_JzCGRVEymVuC9c-fIs/edit?usp=drivesdk/pubhtml?widget=true&amp;headers=false"
                width="100%"
                height="600"
                title="Class Schedule Spreadsheet"
                className="border rounded lg shadow-md"
            ></iframe>
        </div>
    );
}