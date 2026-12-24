import Link from "next/link";
export default function Home() {
  return (
    <main className="grid min-h-svh place-items-center p-6 text-center">
      <div>
        <svg aria-hidden="true" viewBox="0 0 80 72" className="mx-auto w-20">
          <path fill="var(--color-leaf)" d="M40 60Q6 37 40 2Q74 37 40 60" />
          <path fill="var(--color-sage)" d="M40 64Q4 64 2 26Q40 28 40 64" />
          <path fill="var(--color-moss)" d="M40 64Q76 64 78 26Q40 28 40 64" />
        </svg>
        <h1 className="font-display text-8xl tracking-tight sm:text-9xl">Bloom</h1>
        <p className="mt-5 text-lg text-moss">A garden for your goals.</p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-full bg-moss px-6 py-3 text-white"
        >
          Open your garden
        </Link>
      </div>
    </main>
  );
}
