import { clsx } from "clsx";
import Text3D from "@/components/text-3d/Text3D";

interface Props {
  number: string;
  title: string;
  className?: string;
}

/** The numbered title at the top of each homepage section. */
export default function SectionHeader({ number, title, className = "mb-8" }: Props) {
  return (
    <div className={clsx("flex items-center gap-4", className)}>
      <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-accent">
        {number}
      </span>
      <h2 className="m-0">
        <Text3D className="text-[34px] md:text-[46px] tracking-[-0.02em]">{title}</Text3D>
      </h2>
      <span className="flex-1 h-px bg-border ml-2" />
    </div>
  );
}
