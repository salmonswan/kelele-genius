import { defineArrayMember, defineField, defineType } from "sanity";

// The default `block` type only accepts absolute URLs in a link annotation.
// The migrated FAQ answer links to /apply, so the href must allow relative
// paths. Modelling FAQ answers as plain strings would have dropped that link.
const blockMember = defineArrayMember({
  type: "block",
  styles: [
    { title: "Normal", value: "normal" },
    { title: "Heading", value: "h2" },
    { title: "Subheading", value: "h3" },
    { title: "Quote", value: "blockquote" },
  ],
  lists: [
    { title: "Bullet", value: "bullet" },
    { title: "Numbered", value: "number" },
  ],
  marks: {
    decorators: [
      { title: "Bold", value: "strong" },
      { title: "Italic", value: "em" },
    ],
    annotations: [
      defineArrayMember({
        name: "link",
        type: "object",
        title: "Link",
        fields: [
          defineField({
            name: "href",
            type: "url",
            title: "URL",
            validation: (rule) =>
              rule.required().uri({
                allowRelative: true,
                scheme: ["http", "https", "mailto", "tel"],
              }),
          }),
        ],
      }),
    ],
  },
});

export const richText = defineType({
  name: "richText",
  title: "Rich text",
  type: "array",
  of: [blockMember],
});

export const postBody = defineType({
  name: "postBody",
  title: "Body",
  type: "array",
  of: [
    blockMember,
    defineArrayMember({
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          type: "string",
          title: "Alt text",
          description: "Describes the image for screen readers and when it fails to load.",
        }),
      ],
    }),
  ],
});
