import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { dataset, projectId } from "./src/sanity/env";
import { schemaTypes } from "./src/sanity/schemaTypes";
import { structure } from "./src/sanity/structure";

export default defineConfig({
  basePath: "/studio",
  projectId,
  dataset,
  schema: { types: schemaTypes },
  plugins: [structureTool({ structure })],
  document: {
    // The About page is a singleton. Removing these actions stops an editor
    // creating a second one that no query would ever read.
    actions: (input, context) =>
      context.schemaType === "aboutPage"
        ? input.filter(({ action }) => action !== "duplicate" && action !== "delete")
        : input,
  },
});
