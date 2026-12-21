import type { ContentEntryValue, ContentField } from "../../lib/content.ts";

/** Props shared by the entry form control rendered for one content field. */
export interface EntryFieldProps {
  field: ContentField;
  id: string;
  value: ContentEntryValue | undefined;
  onChange: (value: ContentEntryValue) => void;
  invalid: boolean;
  describedBy?: string;
}
