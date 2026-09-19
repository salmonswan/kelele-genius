import { describe, expect, it } from "vitest";
import { videoEmbedUrl } from "./video-embed";

describe("videoEmbedUrl", () => {
  it("plays the common YouTube link shapes", () => {
    const want = "https://www.youtube-nocookie.com/embed/i1IVak5GxdE";
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=i1IVak5GxdE")).toBe(want);
    expect(videoEmbedUrl("https://youtu.be/i1IVak5GxdE?t=3")).toBe(want);
    expect(videoEmbedUrl("https://m.youtube.com/shorts/i1IVak5GxdE")).toBe(want);
  });

  it("plays Vimeo links", () => {
    expect(videoEmbedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
  });

  it("gives up on anything else, so it shows as a link", () => {
    expect(videoEmbedUrl("https://www.youtube.com/@channel")).toBeNull();
    expect(videoEmbedUrl("https://example.com/reel.mp4")).toBeNull();
    expect(videoEmbedUrl("not a link")).toBeNull();
  });
});
