import { createClient } from "next-sanity";
import { apiVersion, dataset, projectId } from "../env";

// Published reads go through Sanity's CDN, which is metered separately from
// the API request budget and is the cheaper of the two on the free plan.
// Draft reads override useCdn and perspective per request in fetch.ts.
export const client = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: true,
  perspective: "published",
  stega: false,
});
