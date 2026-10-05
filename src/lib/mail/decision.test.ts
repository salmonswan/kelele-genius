import { describe, expect, it } from "vitest";
import {
  FEEDBACK_MARKER, checkOutgoing, composeFeedback, kindForStatus, kindForVisibility, longDate,
} from "./decision";

describe("kindForStatus", () => {
  it("names the email for each decision", () => {
    expect(kindForStatus("verified")).toBe("decision_verified");
    expect(kindForStatus("verifiedEmerging")).toBe("decision_emerging");
    expect(kindForStatus("notYet")).toBe("decision_not_yet");
    expect(kindForStatus("rejected")).toBe("decision_rejected");
  });

  it("has no email for an application still waiting", () => {
    expect(kindForStatus("pending")).toBeNull();
    expect(kindForStatus("something")).toBeNull();
  });
});

describe("kindForVisibility", () => {
  it("names the email for publishing and for taking down", () => {
    expect(kindForVisibility(true)).toBe("visibility_published");
    expect(kindForVisibility(false)).toBe("visibility_hidden");
  });
});

describe("composeFeedback", () => {
  it("is just the notes when nothing else is picked", () => {
    expect(composeFeedback("  Portfolio is thin.  ", [], "")).toBe("Portfolio is thin.");
  });

  it("lists what is missing and what would help, as the approved letter does", () => {
    expect(composeFeedback("Portfolio is thin.", ["More samples", "  "], "- Stronger motion\n• Cleaner type\n\n")).toBe(
      "Portfolio is thin.\n\nWhat's missing:\n- More samples\n\nWhat would help:\n- Stronger motion\n- Cleaner type",
    );
  });

  it("leaves a marker when there is nothing at all, so an empty reason cannot be sent by accident", () => {
    expect(composeFeedback("", [], "  ")).toBe(FEEDBACK_MARKER);
  });

  it("needs no marker when only the lists are filled", () => {
    expect(composeFeedback("", ["More samples"], "")).toBe("What's missing:\n- More samples");
  });
});

describe("checkOutgoing", () => {
  it("passes a finished email", () => {
    expect(checkOutgoing("Your application", "Hi Amina,\n\nGood news.\n\nGenius Team")).toEqual([]);
  });

  it("refuses an empty subject or body", () => {
    expect(checkOutgoing("  ", "Hi")).toEqual(["The subject is empty."]);
    expect(checkOutgoing("Hi", " \n ")).toEqual(["The email has no text."]);
  });

  it("refuses a placeholder nobody filled in, and names it", () => {
    expect(checkOutgoing("Hi {{first_name}}", "See {{dashbord_url}} and {{ link }}")).toEqual([
      "These were never filled in: {{first_name}}, {{dashbord_url}}, {{link}}.",
    ]);
  });

  it("refuses the feedback marker left in place", () => {
    expect(checkOutgoing("Hi", `Here's why:\n\n${FEEDBACK_MARKER}`)).toEqual([
      "The feedback still says [Add specific feedback here]. Write it, or remove the line.",
    ]);
  });
});

describe("longDate", () => {
  it("writes a stored day the way a letter would", () => {
    expect(longDate("2027-01-05")).toBe("5 January 2027");
  });

  it("gives back what it cannot read, and nothing for nothing", () => {
    expect(longDate("soon")).toBe("soon");
    expect(longDate("")).toBe("");
  });
});
