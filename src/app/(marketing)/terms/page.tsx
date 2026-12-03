import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { publicPageMetadata } from "@/utils/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Terms of Service",
  description: "The rules for using EventQRapp to create events, send QR invitations and check guests in.",
  path: "/terms",
});

const SECTIONS: LegalSection[] = [
  {
    title: "The service",
    body: <p>EventQRapp lets organizers create events, design invitations, manage guest lists, send invitations with QR passes, check guests in and see reports.</p>,
  },
  {
    title: "Your account",
    body: (
      <ul>
        <li>You must be at least 18 years old and give accurate information.</li>
        <li>Keep your sign-in details private. You are responsible for what happens in your account, including actions by staff you add.</li>
        <li>Tell us promptly if you think someone else has used your account.</li>
      </ul>
    ),
  },
  {
    title: "Guest information and messages",
    body: (
      <ul>
        <li>Upload only guest details you are allowed to use, and invite only people you may lawfully contact.</li>
        <li>You are responsible for the content of your events, invitations and messages.</li>
        <li>Follow the rules of the channels used to deliver them, including email and WhatsApp.</li>
      </ul>
    ),
  },
  {
    title: "Acceptable use",
    body: (
      <>
        <p>You must not:</p>
        <ul>
          <li>send spam, or misleading, abusive or unlawful content;</li>
          <li>upload content you have no right to use;</li>
          <li>copy, forge or misuse QR passes;</li>
          <li>try to access other people&rsquo;s data, or disrupt or attack the service.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Charges and payment",
    body: (
      <>
        <p>Some features are paid, for example invitations charged per invitee. Applicable charges and taxes are shown in the product before you commit to them. If you are allowed to pay later, you must pay the amount billed.</p>
        <p>An event with an unpaid bill cannot be deleted. For questions about a charge or a refund, contact us.</p>
      </>
    ),
  },
  {
    title: "Your content",
    body: <p>You keep your rights in the content you upload. You allow us to store, copy, format and send it as needed to provide the service. The EventQRapp name, software and designs belong to us or our licensors.</p>,
  },
  {
    title: "AI features",
    body: <p>AI suggestions and designs can be wrong or unsuitable. Check them before you use them or send them to anyone.</p>,
  },
  {
    title: "Availability",
    body: <p>We work to keep EventQRapp available, but we do not promise it will be uninterrupted or free of errors. Delivery of email, WhatsApp and SMS messages also depends on other providers. For important events, keep your own copy of your guest list.</p>,
  },
  {
    title: "Suspension and closing an account",
    body: <p>You can stop using EventQRapp at any time and ask us to close your account. We may suspend or close an account that breaks these terms, puts others at risk or leaves charges unpaid. Amounts already due remain payable.</p>,
  },
  {
    title: "Liability",
    body: <p>To the extent the law allows, the service is provided as it is, and we are not liable for indirect or consequential loss, such as lost profit or the cost of a disrupted event. Nothing in these terms limits rights or liability that the law does not allow to be limited.</p>,
  },
  {
    title: "Privacy and changes",
    body: <p>Our <Link href="/privacy-policy">Privacy Policy</Link> explains how we handle information. We may update these terms; the date at the top shows the latest version. If you continue to use EventQRapp after a change, you accept the updated terms.</p>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="3 December 2026"
      intro={<p>These terms apply when you use the EventQRapp website or mobile app. By creating an account or using the service, you agree to them.</p>}
      sections={SECTIONS}
    />
  );
}
