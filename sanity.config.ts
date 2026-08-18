import { defineConfig } from "sanity";
import { defineDocuments, presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";
import { dataset, projectId } from "./src/sanity/env";
import { schemaTypes } from "./src/sanity/schemaTypes";
import { structure } from "./src/sanity/structure";

export default defineConfig({
  basePath: "/studio",
  projectId,
  dataset,
  schema: { types: schemaTypes },
  plugins: [
    structureTool({ structure }),
    presentationTool({
      previewUrl: {
        previewMode: { enable: "/api/draft-mode/enable" },
      },
      resolve: {
        // Opens the right page in the preview pane when an editor is editing a
        // post or the About page, instead of always landing on the home page.
        mainDocuments: defineDocuments([
          { route: "/blog/:slug", filter: `_type == "post" && slug.current == $slug` },
          { route: "/about", filter: `_type == "aboutPage"` },
        ]),
      },
    }),
  ],
  document: {
    // The About page is a singleton. Removing these actions stops an editor
    // creating a second one that no query would ever read.
    actions: (input, context) =>
      context.schemaType === "aboutPage"
        ? input.filter(({ action }) => action !== "duplicate" && action !== "delete")
        : input,
  },
});
