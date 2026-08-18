import type { SchemaTypeDefinition } from "sanity";
import { postBody, richText } from "./blocks";
import { aboutPage } from "./aboutPage";
import { faq } from "./faq";
import { post } from "./post";
import { teamMember } from "./teamMember";

export const schemaTypes: SchemaTypeDefinition[] = [
  richText,
  postBody,
  post,
  aboutPage,
  faq,
  teamMember,
];
