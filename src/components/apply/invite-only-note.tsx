import { Info } from "lucide-react";

// No contact line at all while the CMS field is empty. A placeholder address
// would read as broken to the one person who needs it.
export function InviteOnlyNote({ contactEmail }: { contactEmail: string | null }) {
  return (
    <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-[10px] bg-kelele-pink-glow text-left">
      <Info size={18} className="text-kelele-pink shrink-0 mt-0.5" />
      <span className="text-[13px] text-kelele-pink-dark leading-relaxed">
        Creators join Genius by invitation. If you were invited, use the code
        from your email.
        {contactEmail && (
          <>
            {" "}To ask about joining, email{" "}
            <a href={`mailto:${contactEmail}`} className="font-semibold underline">
              {contactEmail}
            </a>
            .
          </>
        )}
      </span>
    </div>
  );
}
