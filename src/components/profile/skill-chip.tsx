import { experienceBand } from "@/types/creator";

interface Props {
  discipline: string;
  specifications: string[];
  years: number;
  isMain?: boolean;
}

export function ProfileSkillChip({
  discipline,
  specifications,
  years,
  isMain = false,
}: Props) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-kelele-gray-light">
      <span
        className={
          "text-[12px] text-kelele-dark " +
          (isMain ? "font-bold" : "font-medium")
        }
      >
        {discipline}
        {specifications.length > 0 && (
          <span className="font-normal text-kelele-gray-mid"> · {specifications.join(", ")}</span>
        )}
      </span>
      <span className="px-1.5 py-0.5 rounded-full bg-kelele-dark text-white text-[10px] font-semibold">
        {experienceBand(years).label} yrs
      </span>
    </span>
  );
}
