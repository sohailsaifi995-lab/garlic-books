"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">
        {error.message?.includes("database") || error.message?.includes("Neon")
          ? error.message
          : "Please try again. If it keeps happening, check your internet connection."}
      </p>
      <button onClick={reset} className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-accent px-5 font-bold text-side hover:bg-accent-dark">
        Try again
      </button>
    </div>
  );
}
