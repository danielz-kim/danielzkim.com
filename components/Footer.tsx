"use client";

import Text3D from "@/components/text-3d/Text3D";
import SectionHeader from "@/components/SectionHeader";
import { useRef } from "react";
import { usePathname } from "next/navigation";

const EMAIL = "dzk503@berkeley.edu";

const COFFEE_URL = "https://buy.stripe.com/14A9ATcst2Y00py9A17kc00";

const socials = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/danielzkim/" },
  { label: "Twitter", href: "https://x.com/daniel_zkim" },
  { label: "Newsletter", href: "https://thedanscan.substack.com/" },
  {
    label: "Resume",
    href: "https://drive.google.com/file/d/1p63gdl-aifPjrtCgJ7ILW-nPGQy-ciKi/view?usp=sharing",
  },
];

export default function Footer() {
  const pathname = usePathname();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);

  if (pathname.startsWith("/admin")) return null;

  const sendMessage = () => {
    const name = nameRef.current?.value ?? "";
    const email = emailRef.current?.value ?? "";
    const msg = msgRef.current?.value ?? "";
    const subject = encodeURIComponent(
      `Portfolio contact from ${name || "a visitor"}`
    );
    const body = encodeURIComponent(
      `${msg}${email ? `\n\nReply to: ${email}` : ""}`
    );
    window.location.href = `mailto:${EMAIL}?subject=${subject}&body=${body}`;
  };

  return (
    <footer
      id="contact"
      className="px-6 md:px-10 pt-24 md:pt-[104px] pb-20"
    >
      <SectionHeader number="08" title="Contact" />

      <div className="flex gap-11 flex-wrap">
        <div className="flex-1 min-w-[300px] flex flex-col gap-5 basis-[380px]">
          <h3 className="m-0">
            <Text3D className="text-[30px] md:text-[40px] tracking-[-0.01em] text-primary">
              Let&apos;s build something human.
            </Text3D>
          </h3>
          <a
            href={`mailto:${EMAIL}`}
            className="font-mono text-[13px] text-secondary no-underline"
          >
            {EMAIL}
          </a>
          <div className="flex gap-5 flex-wrap">
            {socials.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-xs text-secondary hover:text-primary transition-colors no-underline"
              >
                {label}
              </a>
            ))}
          </div>
          <a
            href={COFFEE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start inline-flex items-center gap-2.5 mt-2 px-5 py-3 rounded-full border border-primary bg-card font-mono text-xs tracking-wide text-primary no-underline hover:bg-primary hover:text-white transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 11h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 12h1.5a2.5 2.5 0 0 1 0 5H17" /><path d="M8.5 7.5c-1-1.3 1-2.2 0-3.5M12.5 7.5c-1-1.3 1-2.2 0-3.5" /></svg>
            Buy me a coffee
          </a>
        </div>

        <div className="flex-1 min-w-[280px] basis-[340px] border border-border rounded-xl p-6 bg-card">
          <span className="label-meta text-tertiary">Send a message</span>
          <div className="flex flex-col gap-3 mt-4">
            <input
              ref={nameRef}
              type="text"
              placeholder="Name"
              className="text-[13.5px] text-primary border border-[#e2e2e0] rounded-lg px-[13px] py-[11px] outline-none bg-background"
            />
            <input
              ref={emailRef}
              type="email"
              placeholder="Email"
              className="text-[13.5px] text-primary border border-[#e2e2e0] rounded-lg px-[13px] py-[11px] outline-none bg-background"
            />
            <textarea
              ref={msgRef}
              placeholder="Message"
              rows={3}
              className="text-[13.5px] text-primary border border-[#e2e2e0] rounded-lg px-[13px] py-[11px] outline-none bg-background resize-y"
            />
            <button
              onClick={sendMessage}
              className="font-mono text-xs tracking-wide text-white bg-primary border-none rounded-lg py-3 cursor-pointer"
            >
              Send
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mt-14 pt-6 border-t border-border-light">
        <span className="font-mono text-[11px] text-[#bdbdbd]">
          © 2026 Daniel Kim ·{" "}
          <a href="/privacy" className="hover:text-secondary transition-colors">
            Privacy
          </a>
        </span>
        <span className="font-mono text-[11px] text-[#bdbdbd]">
          San Francisco Bay Area
        </span>
      </div>
    </footer>
  );
}
