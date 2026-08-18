import { defineField, defineType } from "sanity";

// Singleton. The structure in src/sanity/structure.ts pins it to the document
// id "aboutPage" and sanity.config.ts removes the create/delete/duplicate
// actions, so there can only ever be one.
export const aboutPage = defineType({
  name: "aboutPage",
  title: "About page",
  type: "document",
  fields: [
    defineField({
      name: "heading",
      type: "string",
      description: "The large headline at the top of the About page.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "intro",
      type: "richText",
      description: "The paragraph under the headline.",
      validation: (rule) => rule.required(),
    }),
  ],
  preview: { select: { title: "heading" } },
});
