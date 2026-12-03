import type { ReactNode } from "react";
import Navbar from "@/app/navbar/Navbar";
import Footer from "@/components/Footer";
import { CONTACT_ADDRESS, CONTACT_ENQUIRY_EMAIL } from "@/constants/site";

export type LegalSection = { title: string; body: ReactNode };

// The shared frame of the Terms and Privacy pages: plain static text, so the pages stay readable even when the content service is unreachable.
export default function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <article className="mx-auto w-full max-w-3xl text-[15px] leading-7 text-slate-700 [&_a]:font-semibold [&_a]:text-brand-primary [&_a]:underline [&_li]:mt-2 [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
          <h1 className="text-3xl font-bold text-[#000B2C] sm:text-4xl">{title}</h1>
          <p className="text-sm text-slate-500">Last updated: {updated}</p>
          {intro}
          {sections.map((section, index) => (
            <section key={section.title}>
              <h2 className="mt-10 text-xl font-bold text-[#000B2C]">{index + 1}. {section.title}</h2>
              {section.body}
            </section>
          ))}
          <section>
            <h2 className="mt-10 text-xl font-bold text-[#000B2C]">{sections.length + 1}. Contact us</h2>
            <p>
              Email <a href={`mailto:${CONTACT_ENQUIRY_EMAIL}`}>{CONTACT_ENQUIRY_EMAIL}</a> or write to EventQRapp, {CONTACT_ADDRESS}.
            </p>
          </section>
        </article>
      </main>
      <Footer inner withCta={false} />
    </div>
  );
}
