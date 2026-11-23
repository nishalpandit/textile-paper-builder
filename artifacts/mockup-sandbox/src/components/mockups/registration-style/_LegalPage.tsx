import type { AnchorHTMLAttributes } from 'react';
function Link({children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>){return <a {...props} onClick={e=>e.preventDefault()}>{children}</a>;}

import { legalSections, LEGAL_VERSION } from './_legal';
import './_group.css';

type Props = { kind: 'terms' | 'privacy'; onContinue?: () => void };

export default function LegalPage({ kind, onContinue }: Props) {
  const title = kind === 'terms' ? 'Terms & Conditions' : 'Privacy Policy';
  const other = kind === 'terms'
    ? { href: '/privacy', label: 'Privacy Policy', id: 'link-privacy' }
    : { href: '/terms', label: 'Terms & Conditions', id: 'link-terms' };
  return (
    <section className="legal acct-fade" aria-labelledby="legal-title">
      <div className="acct-card reg-card">
        <header className="legal-head">
          <span className="acct-eyebrow">KING DESIGN STUDIO</span>
          <h1 id="legal-title" data-testid="text-legal-title">{title}</h1>
          <p className="legal-version" data-testid="text-legal-version">Version {LEGAL_VERSION}</p>
        </header>
        <ol className="legal-list">
          {legalSections[kind].map(section => (
            <li key={section.title}>
              <h2>{section.title}</h2>
              <p>{section.text}</p>
            </li>
          ))}
        </ol>
        <nav className="legal-nav" aria-label="Legal navigation">
          <div className="legal-links">
            <Link href={other.href} className="reg-link" data-testid={other.id}>{other.label}</Link>
            <Link href="/" className="reg-link" data-testid="link-back-home">Back to home</Link>
          </div>
          {kind === 'terms' && onContinue && (
            <button type="button" className="acct-btn acct-btn-primary" onClick={onContinue} data-testid="button-terms-continue">
              Continue
            </button>
          )}
        </nav>
      </div>
    </section>
  );
}
