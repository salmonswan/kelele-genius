import type { StructureResolver } from "sanity/structure";

// A named list rather than the default "everything" pane, so an editor opening
// the studio sees four labelled sections instead of a flat type list, and so
// the About page opens the one singleton document directly.
export const structure: StructureResolver = (S) =>
  S.list()
    .title("Content")
    .items([
      S.listItem()
        .title("Blog posts")
        .schemaType("post")
        .child(S.documentTypeList("post").title("Blog posts")),
      S.divider(),
      S.listItem()
        .title("About page")
        .id("aboutPage")
        .child(
          S.document().schemaType("aboutPage").documentId("aboutPage").title("About page"),
        ),
      S.listItem()
        .title("FAQ")
        .schemaType("faq")
        .child(S.documentTypeList("faq").title("FAQ")),
      S.listItem()
        .title("Team")
        .schemaType("teamMember")
        .child(S.documentTypeList("teamMember").title("Team")),
    ]);
