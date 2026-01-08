export default function HomePage() {
  return (
    <main className="flex flex-col items-center justify-center h-screen bg-gray-100">
      <h1 className="text-3xl font-bold mb-4">
        Welcome to NITT DOMS Batch 47 Portal 🎓
      </h1>
      <a
        href="/login"
        className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
      >
        Login Now
      </a>
    </main>
  );
}
