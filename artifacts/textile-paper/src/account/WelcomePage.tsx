import { useEffect } from 'react';
import { Link } from 'wouter';
import './welcome.css';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const productTitle = 'Textile Paper Builder';

export default function WelcomePage() {
  useEffect(() => {
    const prevTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute('content') ?? null;
    document.title = 'Textile Paper Builder — Production papers for Jacquard design';
    meta?.setAttribute('content', 'Specify Warp, Weft, yarn and costing on clean production papers for textile and Jacquard manufacturing.');
    return () => {
      document.title = prevTitle;
      if (meta && prevDesc !== null) meta.setAttribute('content', prevDesc);
    };
  }, []);

  return (
    <div className="welcome-root">
      <div className="welcome-strip" aria-hidden="true">
        <span className="welcome-strip-dot" />
        <span>Production paper workspace for Jacquard designers</span>
        <span className="welcome-strip-dot" />
      </div>
      <header className="welcome-nav">
        <Link href="/" className="welcome-logo" data-testid="link-home">
          <img src={`${base}/account-logo.svg`} alt="" width={28} height={28} />
          <span>Textile Paper Builder</span>
        </Link>
        <Link href="/sign-in" className="welcome-signin" data-testid="link-login">Sign In</Link>
      </header>

      <main>
        <section className="welcome-hero">
          <div className="welcome-hero-inner">
            <div className="welcome-brand">
              <p className="welcome-eyebrow">Warp · Weft · Yarn · Costing</p>
              <h1 className="welcome-title">
                <span className="welcome-title-text">{productTitle}</span>
                <span className="welcome-title-shimmer" aria-hidden="true">{productTitle}</span>
              </h1>
              <div className="welcome-rule" aria-hidden="true" />
              <p className="welcome-sub">Production papers for Jacquard design</p>
            </div>
            <figure className="welcome-sheet">
              <img
                src={`${import.meta.env.BASE_URL}reference-paper-preview.png`}
                alt="Sample textile production paper showing warp, weft and yarn tables with a Jacquard design"
                data-testid="img-sample-paper"
              />
              <figcaption>Sample preview</figcaption>
            </figure>
          </div>
        </section>

        <section className="welcome-cta">
          <Link href="/sign-up" className="welcome-start" data-testid="link-create-account">Get Started</Link>
          <p className="welcome-meta">
            <span>Already have an account? <Link href="/sign-in" data-testid="link-login-inline">Sign In</Link></span>
          </p>
          <p className="welcome-line">
            Precise <em>Warp, Weft and yarn</em> specifications for real manufacturing.
          </p>
          <p className="welcome-local" lang="hi" data-testid="text-local-note">
            आपके पेपर और डिज़ाइन फ़ाइलें इसी कंप्यूटर पर सेव रहती हैं।
          </p>
        </section>
      </main>

      <footer className="welcome-footer">
        <Link href="/sign-in" data-testid="link-footer-signin">Sign In</Link>
        <span aria-hidden="true">|</span>
        <Link href="/sign-up" data-testid="link-footer-signup">Create Account</Link>
        <p>© {new Date().getFullYear()} Textile Paper Builder</p>
      </footer>
    </div>
  );
}
