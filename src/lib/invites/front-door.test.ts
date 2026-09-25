import { describe, expect, it } from "vitest";
import { cameThroughFrontDoor } from "./front-door";

const ID = "8f1b9d2e-0c44-4a77-9a3e-6b5f1d8c2a10";

function request(headers: Record<string, string> = {}): Request {
  return new Request("https://genius.kelelecollective.org/api/invites/check", {
    method: "POST",
    headers,
  });
}

describe("cameThroughFrontDoor", () => {
  // Staging, local development and production before the switch all run
  // without Front Door. The guard has to be invisible there.
  it("allows everything when no Front Door is configured", () => {
    expect(cameThroughFrontDoor(request(), {})).toBe(true);
    expect(cameThroughFrontDoor(request(), { FRONT_DOOR_ID: "  " })).toBe(true);
  });

  it("allows a request carrying the right id", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": ID }), { FRONT_DOOR_ID: ID }),
    ).toBe(true);
  });

  // This is the case the whole guard exists for: somebody found the
  // azurecontainerapps.io address and is spending invite checks on it.
  it("refuses a request with no id at all", () => {
    expect(cameThroughFrontDoor(request(), { FRONT_DOOR_ID: ID })).toBe(false);
  });

  it("refuses a request carrying somebody else's id", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": "not-the-id" }), {
        FRONT_DOOR_ID: ID,
      }),
    ).toBe(false);
  });

  it("ignores the case and the spacing of the header value", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": ` ${ID.toUpperCase()} ` }), {
        FRONT_DOOR_ID: ID,
      }),
    ).toBe(true);
  });
});
