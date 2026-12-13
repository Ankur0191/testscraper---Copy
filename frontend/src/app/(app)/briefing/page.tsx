import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Bell, BookOpen, BrainCircuit, Radio, Sparkles } from "lucide-react";

const capabilities = [
  {
    icon: Radio,
    title: "What matters now",
    description: "A concise view of the developments changing your competitive landscape.",
  },
  {
    icon: BrainCircuit,
    title: "Why it matters",
    description: "Context that connects signals to strategic risks, opportunities and implications.",
  },
  {
    icon: BookOpen,
    title: "What to do next",
    description: "A clearer starting point for decisions, conversations and follow-up actions.",
  },
];

export default function BriefingPage() {
  return (
    <main className="relative min-h-full overflow-hidden bg-[var(--background)] px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-32 -top-36 h-[440px] w-[440px] rounded-full bg-[var(--accent)]/[0.08] blur-3xl" />
        <div className="absolute -bottom-40 -left-24 h-[360px] w-[360px] rounded-full bg-sky-400/[0.07] blur-3xl" />
        <div className="absolute inset-0 opacity-[0.22] [background-image:radial-gradient(var(--text-secondary)_0.7px,transparent_0.7px)] [background-size:22px_22px]" />
      </div>

      <div className="relative mx-auto flex min-h-[calc(100vh-8rem)] max-w-6xl flex-col">
        <Link
          href="/"
          className="mb-10 inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Command Center
        </Link>

        <section className="mx-auto my-auto w-full max-w-4xl text-center">
          <div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--accent)]/20 bg-[var(--accent)]/10 text-[var(--accent)] shadow-lg shadow-[var(--accent)]/10">
            <Sparkles className="h-7 w-7" />
          </div>

          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Coming soon
          </div>

          <p className="mb-4 text-[10px] font-extrabold uppercase tracking-[0.24em] text-[var(--accent)]">
            RivalMap Intelligence
          </p>
          <h1 className="text-4xl font-black tracking-[-0.045em] text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
            Intelligence, <span className="text-[var(--accent)]">with perspective.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-[var(--text-secondary)] sm:text-base">
            Beyond the headlines. Into the intelligence. Briefing will bring the most important
            competitor developments together with the context behind them and the actions worth considering.
          </p>

          <div className="mx-auto mt-10 grid max-w-4xl gap-3 text-left md:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, description }, index) => (
              <article
                key={title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/90 p-5 shadow-sm backdrop-blur"
              >
                <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
                  <Icon className="h-5 w-5" />
                </div>
                <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                  0{index + 1} / Briefing
                </p>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">{title}</h2>
                <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">{description}</p>
              </article>
            ))}
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
              <Bell className="h-4 w-4 text-[var(--accent)]" />
              A new way to stay ahead is in the works
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-xs font-bold text-white shadow-md transition hover:opacity-90"
            >
              Explore Command Center
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        <footer className="mt-12 border-t border-[var(--border)] pt-5 text-center text-[10px] font-medium tracking-wide text-[var(--text-secondary)]">
          RIVALMAP · THE ADVANTAGE OF KNOWING MORE
        </footer>
      </div>
    </main>
  );
}
