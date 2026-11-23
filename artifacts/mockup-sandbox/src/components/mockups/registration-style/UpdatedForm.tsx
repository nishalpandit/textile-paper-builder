import { useState, type ReactNode } from 'react';
import type { AnchorHTMLAttributes } from 'react';
function Link({children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>){return <a {...props} onClick={e=>e.preventDefault()}>{children}</a>;}
import RegistrationForm from './_RegistrationForm';
import { initialRegistrationValues, updateRegistrationValue, validateRegistration, type RegistrationErrors } from './_model';
import type { RegistrationController } from './_controller';
import './_updated.css';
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

export default function UpdatedForm(){const [values,setValues]=useState({...initialRegistrationValues});const [errors,setErrors]=useState<RegistrationErrors>({});const c:RegistrationController={values,errors,generalError:'',notice:'',step:'details',isSubmitting:false,isLoaded:true,verificationEmail:'',code:'',setCode:()=>{},resendAvailableIn:0,setField:(key,value)=>setValues(v=>updateRegistrationValue(v,key,value)),onSubmit:e=>{e.preventDefault();setErrors(validateRegistration(values));},onVerify:e=>e.preventDefault(),onResend:()=>{},onRestart:()=>{}};return <Shell scrollable><RegistrationForm controller={c}/></Shell>;}
