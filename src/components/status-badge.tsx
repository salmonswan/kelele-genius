import {
  CheckCircle2,
  Clock,
  PauseCircle,
  TrendingUp,
  XCircle,
} from "lucide-react";
import type { CreatorStatus } from "@/types/creator";

const STYLES: Record<
  CreatorStatus,
  { label: string; icon: React.ComponentType<{ size: number; className?: string }>; bg: string; fg: string }
> = {
  verified: {
    label: "Verified",
    icon: CheckCircle2,
    bg: "bg-kelele-green-glow",
    fg: "text-kelele-green",
  },
  verifiedEmerging: {
    label: "Emerging",
    icon: TrendingUp,
    bg: "bg-[#E0F7FA]",
    fg: "text-[#00897B]",
  },
  pending: {
    label: "Pending",
    icon: Clock,
    bg: "bg-kelele-orange-glow",
    fg: "text-kelele-orange",
  },
  notYet: {
    label: "Not Yet",
    icon: PauseCircle,
    bg: "bg-kelele-orange-glow",
    fg: "text-kelele-orange",
  },
  rejected: {
    label: "Rejected",
    icon: XCircle,
    bg: "bg-kelele-red-glow",
    fg: "text-kelele-red",
  },
};

export function StatusBadge({ status }: { status: CreatorStatus }) {
  const s = STYLES[status];
  const Icon = s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${s.bg}`}
    >
      <Icon size={12} className={s.fg} />
      <span className={`text-[11px] font-semibold ${s.fg}`}>{s.label}</span>
    </span>
  );
}
