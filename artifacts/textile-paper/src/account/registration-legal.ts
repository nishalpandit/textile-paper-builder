import { LEGAL_VERSION } from './registration-model';
export { LEGAL_VERSION };

export const legalSections = {
  terms: [
    { title: 'Your account', text: 'Textile Paper Builder is a KING DESIGN STUDIO tool for preparing textile production sheets. Register with accurate contact and billing information. Keep your password private and use only an account you are authorised to access. Account creation and online sign-in require an internet connection.' },
    { title: 'Your designs and production work', text: 'Only upload or use designs you own or have permission to use. Your designs remain yours. Check dimensions, yarn details, calculations and production specifications before using a sheet for manufacturing. Welcome-page sample designs and figures are demonstrations, not verified production instructions.' },
    { title: 'Local storage and backups', text: 'Your production papers and design files are saved on the computer where you work. Signing in on another computer does not automatically transfer, synchronise or back up those files. Keep your own exported backups before clearing browser data, uninstalling the app or changing computers.' },
    { title: 'Responsible use', text: 'Do not misuse the service, attempt unauthorised access, share harmful content or interfere with other users. Features requiring online services may be unavailable during connectivity issues or maintenance. Any future paid service must show its price and applicable billing terms before purchase; creating this account is not a payment authorisation.' },
    { title: 'Your agreement', text: 'Continue to the registration form after reading these terms. On that form, you must explicitly agree to these Terms & Conditions and the Privacy Policy before creating an account. For questions about your account or these terms, contact KING DESIGN STUDIO through your existing support channel.' },
  ],
  privacy: [
    { title: 'Account information', text: 'We collect the full name, email address, phone number, company or designer name, city, state, pincode and country you provide when registering. You may also provide a GST number and billing address. This information is used to manage your account, contact you about the service, and prepare billing details where applicable.' },
    { title: 'Authentication', text: 'Authentication is handled by Clerk, our identity service provider. Your password is submitted to the authentication service for secure account management; it is not saved in production papers or the application’s billing-profile metadata. Email verification confirms access to your email address. The contact phone field is not an SMS sign-in or phone-verification service.' },
    { title: 'Account profile and local papers are separate', text: 'Your registration profile is associated with your online account and can be available when that account is used on another computer. Production papers and design files remain local to the computer where they were saved unless a separate transfer or storage feature is used. Account registration does not enable automatic paper synchronisation or cloud backup.' },
    { title: 'Sessions and your choices', text: 'Essential session technology is used to keep you signed in and protect account access. Do not use a shared computer without signing out. To ask about correcting or deleting account information, contact KING DESIGN STUDIO through your existing support channel. Keep local backups of your own papers independently of your account.' },
  ],
} as const;
