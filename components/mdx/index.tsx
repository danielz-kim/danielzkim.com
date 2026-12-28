import Text3D from "@/components/text-3d/Text3D";
import Callout from "./Callout";
import PullQuote from "./PullQuote";
import StatRow from "./StatRow";
import BeforeAfter from "./BeforeAfter";
import ImageCaption from "./ImageCaption";
import VisualPlaceholder from "./VisualPlaceholder";

/** Headings in posts and case studies. Ones with links or formatting stay flat. */
const heading = (Tag: "h2" | "h3", className: string) =>
  function Heading({ children }: { children?: React.ReactNode }) {
    return (
      <Tag>
        {typeof children === "string" ? (
          <Text3D className={className}>{children}</Text3D>
        ) : (
          children
        )}
      </Tag>
    );
  };

export const mdxComponents = {
  h2: heading("h2", "text-[28px] md:text-[32px] tracking-[-0.01em]"),
  h3: heading("h3", "text-[24px] md:text-[26px] tracking-[-0.01em]"),
  Callout,
  PullQuote,
  StatRow,
  Stat: StatRow.Stat,
  BeforeAfter,
  ImageCaption,
  VisualPlaceholder,
};
