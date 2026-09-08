import type { PublicCreator } from "@/types/creator";

interface Props {
  creator: PublicCreator;
}

export function ClientsCard({ creator }: Props) {
  if (creator.clients.length === 0) return null;
  return (
    <div className="rounded-xl bg-white border border-kelele-gray-border p-4">
      <h3 className="font-heading font-semibold text-sm text-kelele-dark">
        Clients I&apos;ve worked for
      </h3>
      <p className="mt-1.5 text-[13px] text-kelele-gray-mid leading-relaxed">
        {creator.clients.join(", ")}
      </p>
    </div>
  );
}
