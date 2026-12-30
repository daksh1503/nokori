/** What a step tells about the form in it. */
export type FormState = {
  isOpen: boolean;
  /** Something is typed in it that is not saved. */
  unsaved: boolean;
};
