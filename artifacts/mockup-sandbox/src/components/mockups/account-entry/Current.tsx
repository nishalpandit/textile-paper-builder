import type { ReactNode } from 'react';
import { CheckCircle2, HardDrive } from 'lucide-react';
import './_group.css';

// Extracted from AccountRoot.tsx before the reference-led redesign.
// Router links are inert so this remains an isolated visual baseline.
const basePath = '/__mockup';
function Link({ href: _href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href="#" onClick={event => event.preventDefault()} {...props}>{children}</a>;
}
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="acct">
      <header className="acct-top">
        <Link href="/" className="acct-brand" data-testid="link-home">
          <img src={`${basePath}/account-logo.svg`} alt="" />
          <span>Textile Paper Builder<small>प्रोडक्शन पेपर वर्कस्पेस</small></span>
        </Link>
      </header>
      <main className="acct-main">{children}</main>
    </div>
  );
}
function LocalNote() {
  return (
    <div className="acct-note" data-testid="text-local-note">
      <HardDrive size={18} aria-hidden />
      <span>यही खाता दूसरे कंप्यूटर पर भी लॉग इन के लिए चलेगा। लेकिन आपके पेपर और डिज़ाइन फ़ाइलें उसी कंप्यूटर पर सेव रहती हैं — वे सिंक या क्लाउड में बैकअप <strong>नहीं</strong> होतीं।</span>
    </div>
  );
}
export function Current() {
  return (
    <Shell>
      <div className="acct-hero acct-fade">
        <section>
          <span className="acct-eyebrow">मुख्य खाता</span>
          <h1 className="acct-h1">लूम की असली स्पेसिफ़िकेशन, <em>एक ही खाते</em> से।</h1>
          <p className="acct-lead">एक बार खाता बनाइए, फिर किसी भी कंप्यूटर पर उसी ईमेल से लॉग इन कीजिए। वार्प, वेफ़्ट और यार्न की आपकी शीट्स वैसे ही काम करती रहेंगी जैसे अभी करती हैं।</p>
          <ul className="acct-points">
            <li><CheckCircle2 size={18} aria-hidden /> ईमेल सत्यापन और पासवर्ड रीसेट की सुविधा</li>
            <li><CheckCircle2 size={18} aria-hidden /> Windows ऐप को ब्राउज़र से सुरक्षित रूप से जोड़ें</li>
            <li><CheckCircle2 size={18} aria-hidden /> मौजूदा पेपर और फ़ाइलें इस कंप्यूटर पर सुरक्षित रहती हैं</li>
          </ul>
        </section>
        <section className="acct-card">
          <h2>शुरू करें</h2>
          <p>नए हैं तो खाता बनाइए। पहले से खाता है तो लॉग इन कीजिए।</p>
          <div className="acct-stack">
            <Link href="/sign-up" className="acct-btn acct-btn-primary" data-testid="link-create-account">नया खाता बनाएँ <small>Create account</small></Link>
            <Link href="/sign-in" className="acct-btn acct-btn-ghost" data-testid="link-login">लॉग इन करें <small>Log in</small></Link>
            <LocalNote />
          </div>
        </section>
      </div>
    </Shell>
  );
}
