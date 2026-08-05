// =============================================================================
// Legal document content — Terms & Conditions + Privacy Policy.
// -----------------------------------------------------------------------------
// ⚠️ PLACEHOLDER COPY. Transcribed VERBATIM from the ON-SET prototype
// (.planning/onset-analysis/dc-source.jsx TERMS/PRIVACY arrays). English-only
// by design — the legal screen forces LTR regardless of app language.
// Replace with the final reviewed legal copy before launch, and bump the
// consent version constant (src/shared/constants/legal.ts) when that lands.
// =============================================================================

export interface LegalSection {
  id: string;
  title: string;
  body: string;
}

export const LEGAL_LAST_UPDATED = '27 July 2026';

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: 't1',
    title: 'Definitions',
    body: 'In these terms, “On-Set”, “we” and “us” mean the platform operator; “talent” means a registered performer; “client” means a producer, agency or casting director; and “booking” means a confirmed engagement agreed through the platform. Placeholder copy for layout review.',
  },
  {
    id: 't2',
    title: 'Acceptance and eligibility',
    body: 'By creating an account you confirm that you are at least eighteen years old, or that a parent or legal guardian has created and manages the account on behalf of a minor. Continued use of the platform constitutes acceptance of these terms as amended from time to time.',
  },
  {
    id: 't3',
    title: 'Identity verification',
    body: 'We verify every account against a government-issued identity document before it can appear in search results. Verification data is reviewed by a restricted internal team, is never shown to other users, and is used only to confirm that a person is who they claim to be.',
  },
  {
    id: 't4',
    title: 'Subscriptions and payments',
    body: 'The platform is currently free to use. When paid plans are introduced, pricing, billing cycles and cancellation terms will be presented before any payment is taken, and content already published under the free tier remains accessible.',
  },
  {
    id: 't5',
    title: 'Acceptable use',
    body: 'You agree not to post misleading listings, solicit payment from talent for auditions, upload content you do not own, or contact other users outside the purposes of casting. Automated scraping of profiles and media is prohibited.',
  },
  {
    id: 't6',
    title: 'Minor accounts',
    body: 'Accounts for talent under eighteen must be created and operated by a parent or legal guardian, who is responsible for all activity on the account. Certain skills, media types and role categories are restricted or hidden on minor accounts.',
  },
  {
    id: 't7',
    title: 'Bookings and agreements between users',
    body: 'On-Set introduces talent and clients but is not a party to any engagement between them. Fees, call times, working conditions and cancellation arrangements are agreed directly between the two parties, subject to applicable Egyptian labour law.',
  },
  {
    id: 't8',
    title: 'User content and intellectual property',
    body: 'You retain ownership of the photographs, self-tapes and text you upload, and grant us a limited licence to host, display and reproduce that content for the purpose of operating the platform. You may withdraw that licence by deleting the content.',
  },
  {
    id: 't9',
    title: 'Privacy and data protection',
    body: 'Personal data is processed in line with our Privacy Policy and with Egyptian Law No. 151 of 2020 on Personal Data Protection. Where the two documents overlap, the Privacy Policy governs how data is handled.',
  },
  {
    id: 't10',
    title: 'Reporting and disciplinary action',
    body: 'Any user may report a listing, message or profile. Reports are reviewed by our trust team, and we may warn, restrict, suspend or permanently remove an account, with reasons given in writing where practicable.',
  },
  {
    id: 't11',
    title: 'Defamation and misrepresentation',
    body: 'Publishing false credits, impersonating another person, or making unfounded public allegations about another user may result in immediate suspension and, where warranted, referral to the competent authorities.',
  },
  {
    id: 't12',
    title: 'Disclaimers and limitation of liability',
    body: 'The platform is provided on an “as is” basis. To the fullest extent permitted by law we exclude liability for indirect or consequential loss, including lost bookings, arising from use of or inability to use the service.',
  },
  {
    id: 't13',
    title: 'Indemnification',
    body: 'You agree to indemnify On-Set against claims, damages and reasonable legal costs arising from your breach of these terms, your content, or your conduct towards other users on or off the platform.',
  },
  {
    id: 't14',
    title: 'Modification and termination',
    body: 'We may amend these terms and will give notice of material changes in the application. You may close your account at any time; certain records are retained where a legal obligation requires it.',
  },
  {
    id: 't15',
    title: 'General provisions',
    body: 'These terms are governed by the laws of the Arab Republic of Egypt, and the courts of Cairo have exclusive jurisdiction. If any provision is held unenforceable, the remaining provisions continue in force.',
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: 'p1',
    title: 'Introduction',
    body: 'This policy explains what personal data On-Set collects, why we collect it, how long we keep it and the rights you hold over it. It applies to talent, guardians of minor talent, agents and clients.',
  },
  {
    id: 'p2',
    title: 'Categories of data we collect',
    body: 'We collect account data such as name and phone number; profile data such as measurements, skills and media; verification data such as identity document images; and technical data such as device type and approximate location.',
  },
  {
    id: 'p3',
    title: 'How we use your data',
    body: 'Data is used to operate your profile, match you with relevant casting calls, verify identity, prevent fraud and impersonation, and communicate service updates. We do not sell personal data to third parties.',
  },
  {
    id: 'p4',
    title: 'Special provisions for minor talent data',
    body: 'Minor profiles are created and controlled by a verified guardian. Contact details of minors are never displayed, discovery is limited to age-appropriate roles, and guardians may export or delete the profile at any time.',
  },
  {
    id: 'p5',
    title: 'Protection of sensitive identity data',
    body: 'Identity documents are encrypted at rest, are accessible only to the verification team, are never visible to clients, and are deleted once verification is complete unless a legal retention obligation applies.',
  },
  {
    id: 'p6',
    title: 'Data sharing and disclosure',
    body: 'Profile information you publish is visible to verified clients. We share limited data with infrastructure and payment providers under contract, and disclose data to authorities only where legally compelled.',
  },
  {
    id: 'p7',
    title: 'Data security',
    body: 'We apply encryption in transit and at rest, role-based internal access, logging of administrative actions, and periodic review of our controls. No system is perfectly secure, and we will notify you of any breach affecting your data.',
  },
  {
    id: 'p8',
    title: 'Data retention',
    body: 'Account data is retained while your account is active. After closure, most data is deleted within ninety days, except records we must keep for legal, accounting or dispute-resolution purposes.',
  },
  {
    id: 'p9',
    title: 'User rights',
    body: 'You may access, correct, export or delete your data, withdraw consent, object to certain processing, and lodge a complaint with the competent data protection authority. Requests are answered within thirty days.',
  },
  {
    id: 'p10',
    title: 'Cookies and similar technologies',
    body: 'We use a small number of essential cookies to keep you signed in and to remember your language preference, and aggregated analytics to understand how screens are used. No advertising trackers are used.',
  },
  {
    id: 'p11',
    title: 'International data transfers',
    body: 'Some infrastructure providers process data outside Egypt. Where that happens we rely on contractual safeguards requiring a level of protection equivalent to that provided under Egyptian law.',
  },
  {
    id: 'p12',
    title: 'Changes to this policy and contact',
    body: 'We will notify you in the application before material changes take effect. Questions and data requests can be sent to legal@onset.app or to our registered address in Cairo.',
  },
];
