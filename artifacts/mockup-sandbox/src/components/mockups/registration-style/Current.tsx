import type { ReactNode } from 'react';
import type { AnchorHTMLAttributes } from 'react';
function Link({children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>){return <a {...props} onClick={e=>e.preventDefault()}>{children}</a>;}
import LegalPage from './_LegalPage';
import './_group.css';
function Shell({ children, scrollable = false }: { children: ReactNode; scrollable?: boolean }) {
  return (
    <div className={`acct${scrollable ? ' acct-scrollable' : ''}`}>
      <header className="acct-top">
        <Link href="/" className="acct-brand" data-testid="link-home">
          <img src={'/__mockup/images/textile-account-baseline.svg'} alt="" />
          <span>Textile Paper Builder<small>प्रोडक्शन पेपर वर्कस्पेस</small></span>
        </Link>
      </header>
      <main className="acct-main">{children}</main>
    </div>
  );
}

export default function Current(){return <Shell scrollable><LegalPage kind="terms" onContinue={()=>{}} /></Shell>;}
