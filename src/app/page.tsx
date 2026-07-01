import Link from "next/link";

export default function Home() {
  return (
    <>
      <h1>A mirror for your worldview</h1>
      <p className="muted">
        Answer a set of statements and see a map of where you stand on the big questions —
        knowledge, morality, meaning, freedom. Not a verdict on who you are; a starting point
        for reflection.
      </p>
      <div className="card">
        <p style={{ margin: 0 }}>
          <strong>A mirror, not a diagnosis.</strong> This is a reflective instrument, not a
          validated psychometric test. It shows you tensions and leanings — it doesn&apos;t rank you.
        </p>
      </div>
      <p style={{ marginTop: "1.5rem" }}>
        <Link className="btn" href="/consent">Begin</Link>
      </p>
      <p className="muted" style={{ fontSize: ".85rem" }}>
        ~5–8 minutes · anonymous · <Link href="/methodology">how it works</Link>
      </p>
    </>
  );
}
