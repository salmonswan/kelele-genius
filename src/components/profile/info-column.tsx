import { specialtyLabels } from "@/lib/constants";
import type { PublicCreator } from "@/types/creator";

interface Props {
  creator: PublicCreator;
}

export function InfoColumn({ creator }: Props) {
  const sections: React.ReactNode[] = [];

  if (creator.specialties.length > 0) {
    sections.push(
      <MiniSection
        key="specialises"
        title="Specialises in"
        chips={creator.specialties.slice(0, 5).map((s) => specialtyLabels[s])}
      />,
    );
  }
  if (creator.software.length > 0) {
    sections.push(
      <MiniSection
        key="toolkit"
        title="Toolkit"
        chips={creator.software.slice(0, 5)}
      />,
    );
  }
  if (creator.services) {
    sections.push(
      <MiniSection key="services" title="Services" body={creator.services} />,
    );
  }

  if (sections.length === 0) return null;

  return <div className="flex flex-col gap-2.5 h-full">{sections}</div>;
}

function MiniSection({
  title,
  chips,
  body,
}: {
  title: string;
  chips?: string[];
  body?: string;
}) {
  return (
    <div className="flex-1 rounded-xl bg-white border border-kelele-gray-border p-4">
      <h3 className="font-heading font-semibold text-sm text-kelele-dark">
        {title}
      </h3>
      {body && (
        <p className="mt-2 text-sm text-kelele-dark leading-relaxed">{body}</p>
      )}
      {chips && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((label) => (
            <span
              key={label}
              className="px-2.5 py-1 rounded-md bg-kelele-gray-light text-xs font-medium text-kelele-dark"
            >
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
