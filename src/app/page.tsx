import { Newspaper } from "lucide-react";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 py-16 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-10 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          <Newspaper className="h-3.5 w-3.5" />
          <span>Daily Brief</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Codzienne podsumowanie wiadomości
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Szkielet aplikacji jest gotowy. Konfiguracja źródeł znajduje się w{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-sm dark:bg-zinc-800">
            config/sources.json
          </code>
          , a wytyczne redakcyjne w{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-sm dark:bg-zinc-800">
            config/editorial-rules.md
          </code>
          .
        </p>
      </main>
    </div>
  );
}
