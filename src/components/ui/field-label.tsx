export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-sm font-semibold text-kelele-dark block">
      {children}
    </label>
  );
}
