import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { publicPageMetadata } from "@/utils/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Privacy Policy",
  description: "What information EventQRapp collects, how it is used, who it is shared with and the choices you have.",
  path: "/privacy-policy",
});

const SECTIONS: LegalSection[] = [
  {
    title: "Who this covers",
    body: (
      <>
        <p>This policy covers the EventQRapp website and mobile app. It applies to:</p>
        <ul>
          <li><strong>Account holders:</strong> organizers, the staff they add, and administrators.</li>
          <li><strong>Guests:</strong> people an organizer invites to an event.</li>
          <li><strong>Visitors:</strong> people who browse the site or contact us.</li>
        </ul>
        <p>An organizer decides who to invite and what guest details to upload, and is responsible for having the right to share them with us. We process guest details to run that organizer&rsquo;s event.</p>
      </>
    ),
  },
  {
    title: "Information we collect",
    body: (
      <>
        <ul>
          <li><strong>Account details:</strong> name, email address, mobile number, account type, organization name, logo and profile photo, and your choice about marketing messages. Passwords are stored in scrambled (hashed) form. For a staff account, the temporary password set by the organizer or an administrator is also kept encrypted, so they can view it until the staff member changes it.</li>
          <li><strong>Event details:</strong> titles, dates, venues, sessions, categories, invitation designs and the images you upload.</li>
          <li><strong>Guest details:</strong> name, email address, mobile number, company, professional or other identity fields, dietary preference, number of guests and the sessions they may attend.</li>
          <li><strong>Event activity:</strong> invitations sent and their delivery status, QR passes and check-in records.</li>
          <li><strong>Billing records:</strong> amounts, invoices and payment status.</li>
          <li><strong>Messages to us:</strong> what you send through the contact form or by email.</li>
          <li><strong>Security records:</strong> a log of important actions taken in an account, and server logs that can include technical details such as your IP address.</li>
        </ul>
        <p>The camera is used only when you choose to take a profile photo or scan a guest&rsquo;s QR code.</p>
      </>
    ),
  },
  {
    title: "Signing in with Google",
    body: (
      <>
        <p>If you choose &ldquo;Continue with Google&rdquo;, Google tells us your name, your email address, whether that address is verified and an identifier for your Google account. We use these only to create your account and sign you in.</p>
        <p>We do not receive your Google password, and we do not ask for access to your Gmail, contacts, calendar or files. We do not sell this information or use it for advertising.</p>
      </>
    ),
  },
  {
    title: "How we use information",
    body: (
      <ul>
        <li>To create accounts, sign you in and verify your email address or mobile number.</li>
        <li>To create events, send invitations and notices, issue QR passes and record check-ins.</li>
        <li>To show organizers reports about their own events.</li>
        <li>To calculate charges and keep billing records.</li>
        <li>To answer questions and provide support.</li>
        <li>To protect the service, prevent misuse and meet legal obligations.</li>
        <li>To send product updates and offers, if you have agreed to receive them. You can opt out at any time by writing to us.</li>
      </ul>
    ),
  },
  {
    title: "Who we share it with",
    body: (
      <>
        <p>We do not sell personal information. It is available to:</p>
        <ul>
          <li><strong>The organizer</strong> of the event and the staff they assign to it, for that event&rsquo;s guests.</li>
          <li><strong>EventQRapp administrators</strong>, to operate and support the service.</li>
          <li><strong>Service providers</strong> that work on our behalf: hosting, database and file storage; email delivery (such as Brevo); WhatsApp messaging (Meta&rsquo;s WhatsApp Business service); SMS delivery for verification codes; payment processing (such as Razorpay) where online payment is offered; Google for sign-in; and AI services used for invitation design and the Event Assistant.</li>
          <li><strong>Authorities</strong>, when the law requires it.</li>
        </ul>
        <p>These providers may process information outside your country.</p>
      </>
    ),
  },
  {
    title: "AI features",
    body: (
      <>
        <p>When you ask for an AI invitation design, the instructions and images you give for it are sent to an AI design service.</p>
        <p>When you use the Event Assistant, your request is processed by an AI model. The assistant is built to remove sensitive details before sending text to the model, but please do not type passwords, payment details or identity numbers into it. Assistant conversations are kept for up to 90 days.</p>
      </>
    ),
  },
  {
    title: "Cookies and device storage",
    body: (
      <p>We use cookies and browser storage that are needed for the service to work: to keep you signed in, remember which sign-in page applies to you and save unfinished forms. We do not use advertising cookies. You can clear them in your browser, which will sign you out.</p>
    ),
  },
  {
    title: "How long we keep information",
    body: (
      <>
        <p>We keep account and event information while the account or event exists. Verification codes and sign-in sessions expire automatically.</p>
        <ul>
          <li>An organizer or administrator can delete an event permanently along with its data. An event with an unpaid bill cannot be deleted until the bill is settled.</li>
          <li>A guest who already has activity, such as a sent invitation or a check-in, may be set aside rather than erased when removed from a list.</li>
          <li>A record of important account actions, and records we must keep by law, can remain after other data is deleted.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Your choices and rights",
    body: (
      <>
        <p>You can update many account details in Settings. You can ask us to show, correct or delete your personal information, or to close your account, by writing to us. We may need to confirm who you are first.</p>
        <p>If you are a guest, you can ask the organizer who invited you, or write to us and we will help.</p>
        <p>You can remove EventQRapp&rsquo;s access to your Google account at any time from your Google Account settings.</p>
      </>
    ),
  },
  {
    title: "Security",
    body: <p>We use measures such as encrypted connections, encrypted or hashed passwords and access limited by role. No online service can promise complete security.</p>,
  },
  {
    title: "Changes to this policy",
    body: <p>We may update this policy. The date at the top shows the latest version. Our <Link href="/terms">Terms of Service</Link> also apply when you use EventQRapp.</p>,
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="3 December 2026"
      intro={<p>EventQRapp helps organizers create events, send QR invitations and check guests in. This policy explains what information we collect, why, and the choices you have.</p>}
      sections={SECTIONS}
    />
  );
}
