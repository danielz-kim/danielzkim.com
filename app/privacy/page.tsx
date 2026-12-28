import Text3D from "@/components/text-3d/Text3D";
export const metadata = {
  title: "Privacy — Daniel Kim",
  description: "What this site collects, and how it uses data from my WHOOP account.",
};

const EMAIL = "dzk503@berkeley.edu";

const sections: { heading: string; body: React.ReactNode }[] = [
  {
    heading: "Visitors",
    body: (
      <>
        This site doesn&apos;t use analytics, ads or tracking cookies, and
        doesn&apos;t ask you to create an account. The contact form doesn&apos;t
        send anything to a server: it opens your own email app with your
        message filled in. Like any website, the hosting provider (Vercel) may
        keep standard server logs, such as IP addresses and request times, to
        run and secure the service.
      </>
    ),
  },
  {
    heading: "WHOOP data",
    body: (
      <>
        The homepage shows data from my own WHOOP account, read through
        WHOOP&apos;s API. The night field shows
        about a year of my nights: the date, recovery score, time asleep, and
        when I went to bed and woke up. The integration only connects to my
        account and reads recovery and sleep data, never any other
        person&apos;s, and those are the only fields shown publicly. The
        sign-in tokens WHOOP issues are kept in a private database so the
        numbers stay up to date. Nothing from WHOOP is sold, shared, or used
        for anything else, and I can disconnect it at any time.
      </>
    ),
  },
  {
    heading: "Other services",
    body: (
      <>
        Some pages show public stats from Chess.com, book
        covers from Open Library, and an embedded chess bot from ChessTwin.
        Loading those may send your browser&apos;s request to those services,
        which have their own privacy policies.
      </>
    ),
  },
  {
    heading: "Contact",
    body: (
      <>
        Questions about this policy? Email{" "}
        <a href={`mailto:${EMAIL}`} className="underline underline-offset-2 hover:text-primary">
          {EMAIL}
        </a>
        .
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="pt-28 pb-24">
      <div className="max-w-grid mx-auto px-6">
        <h1 className="mb-5">
          <Text3D className="text-[44px] md:text-[56px] tracking-[-0.02em] text-primary">
            Privacy
          </Text3D>
        </h1>
        <p className="font-mono text-sm text-tertiary mb-12">Last updated December 24, 2026</p>
        <div className="space-y-10 max-w-[640px]">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="mb-3">
                <Text3D className="text-[26px] md:text-[30px] tracking-[-0.01em] text-primary">
                  {s.heading}
                </Text3D>
              </h2>
              <p className="text-base text-secondary leading-[1.8]">{s.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
