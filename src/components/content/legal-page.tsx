export type LegalBlock = { p: string } | { ul: string[] };

export function LegalPage({
  title,
  lastUpdated,
  children,
}: {
  title: string;
  lastUpdated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">
        {title}
      </h1>
      <p className="mt-1 text-sm text-kelele-gray-mid">
        Last updated: {lastUpdated}
      </p>
      <div className="mt-8 flex flex-col gap-6">{children}</div>
    </div>
  );
}

export function LegalSection({
  heading,
  blocks,
}: {
  heading: string;
  blocks: LegalBlock[];
}) {
  return (
    <section>
      <h2 className="font-heading font-semibold text-lg text-kelele-dark">
        {heading}
      </h2>
      <div className="mt-2 flex flex-col gap-2 text-sm text-kelele-gray-mid leading-relaxed">
        {blocks.map((block, i) =>
          "p" in block ? (
            <p key={i}>{block.p}</p>
          ) : (
            <ul key={i} className="list-disc pl-5 flex flex-col gap-1">
              {block.ul.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ),
        )}
      </div>
    </section>
  );
}
