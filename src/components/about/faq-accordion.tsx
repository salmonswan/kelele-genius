"use client";

import type { ReactNode } from "react";
import { Accordion } from "@base-ui/react/accordion";
import { ChevronDown } from "lucide-react";

export interface FaqItem {
  question: string;
  answer: ReactNode;
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  return (
    <Accordion.Root className="mt-4 border-t border-kelele-gray-border">
      {items.map((item) => (
        <Accordion.Item
          key={item.question}
          className="border-b border-kelele-gray-border"
        >
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-4 text-left font-heading font-semibold text-kelele-dark">
              <span>{item.question}</span>
              <ChevronDown
                size={18}
                className="shrink-0 text-kelele-gray-mid transition-transform duration-200 group-data-[panel-open]:rotate-180"
              />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel className="text-sm text-kelele-gray-text leading-relaxed">
            <div className="pb-4">{item.answer}</div>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
