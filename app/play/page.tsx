import Text3D from "@/components/text-3d/Text3D";
import FadeIn from "@/components/FadeIn";

export const metadata = {
  title: "Play — Daniel Kim",
  description: "Play chess against a bot trained on my game history.",
};

export default function PlayPage() {
  return (
    <div className="pt-28 pb-24">
      <div className="max-w-grid mx-auto px-6">
        <FadeIn>
          <div className="mb-16">
            <h1 className="mb-5">
              <Text3D className="text-[44px] md:text-[56px] tracking-[-0.02em] text-primary">
                Play
              </Text3D>
            </h1>
            <p className="text-lg text-secondary leading-relaxed">
              This is where the website gets weird. In a good way.
            </p>
          </div>
        </FadeIn>

        <section className="mb-24">
          <FadeIn>
            <div className="mb-8">
              <h2 className="mb-4">
                <Text3D className="text-[28px] md:text-[34px] tracking-[-0.01em] text-primary">
                  Play chess against my style
                </Text3D>
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                A bot trained on my game history from Chess.com, built with{" "}
                <a
                  href="https://chesstwin.danielzkim.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-primary"
                >
                  ChessTwin
                </a>
                . It plays like me — aggressive openings, positional
                middlegame, occasional blunder. Don&apos;t read too much into
                the losses.
              </p>
            </div>
          </FadeIn>

          <FadeIn>
            <iframe
              src="https://chesstwin.danielzkim.com/embed/dbossehc"
              title="Play dbossehc's chess bot"
              width={420}
              height={600}
              className="block w-[420px] max-w-full border-0 rounded-xl"
            />
          </FadeIn>
        </section>
      </div>
    </div>
  );
}
