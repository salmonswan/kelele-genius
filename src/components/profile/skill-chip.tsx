import { experienceBand } from "@/types/creator";

interface Props {
  discipline: string;
  specification?: string | null;
  years: number;
  isMain?: boolean;
}

export function ProfileSkillChip({
  discipline,
  specification,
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
        {specification && <> {specification}</>}
      </span>
      <span className="px-1.5 py-0.5 rounded-full bg-kelele-dark text-white text-[10px] font-semibold">
        {experienceBand(years).label} yrs
      </span>
    </span>
  );
}
