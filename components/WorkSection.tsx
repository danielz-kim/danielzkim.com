import SectionHeader from "@/components/SectionHeader";
import WorkHistoryRow from "@/components/WorkHistoryRow";
import workHistoryData from "@/content/work-history.json";
import type { WorkHistoryEntry } from "@/lib/types";

export default function WorkSection() {
  const workHistory = workHistoryData as WorkHistoryEntry[];

  return (
    <section id="work" className="px-6 md:px-10 pt-24 md:pt-[104px]">
      <SectionHeader number="02" title="Work" />
      {workHistory.length === 0 ? (
        <div className="border-[1.5px] border-dashed border-[#dcdcda] rounded-xl p-9 flex items-center justify-center">
          <span className="font-mono text-xs tracking-[0.04em] text-faint">
            Coming soon...
          </span>
        </div>
      ) : (
        <div>
          {workHistory.map((entry) => (
            <WorkHistoryRow key={entry.company} entry={entry} />
          ))}
        </div>
      )}
      <div className="border-t border-border-light" />
    </section>
  );
}
