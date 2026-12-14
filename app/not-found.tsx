import Link from "next/link";
import { Footer, Sheet } from "./components/Sheet";

export default function NotFound() {
  return (
    <main className="page">
      <header className="top">
        <div className="ui brand">Aboki rate</div>
      </header>
      <Sheet>
        <section className="s-hero">
          <h1 className="lead">There’s no page here.</h1>
          <p className="empty">
            Day pages begin on Sunday 13 December 2026, when collection started, and each new day gets its page with its
            first rate, just after midnight WAT. They live at addresses like <span className="nowrap">/d/2026-12-14</span>.
          </p>
          <p>
            <Link className="pill btn-ink" href="/">
              See today’s rate
            </Link>
          </p>
        </section>
      </Sheet>
      <Footer />
    </main>
  );
}
