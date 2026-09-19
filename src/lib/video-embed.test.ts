import { describe, expect, it } from "vitest";
import { videoEmbedUrl, videoThumbnailUrl } from "./video-embed";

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

describe("videoThumbnailUrl", () => {
  it("gives YouTube's still picture for every YouTube link shape", () => {
    const want = "https://i.ytimg.com/vi/i1IVak5GxdE/hqdefault.jpg";
    expect(videoThumbnailUrl("https://www.youtube.com/watch?v=i1IVak5GxdE")).toBe(want);
    expect(videoThumbnailUrl("https://youtu.be/i1IVak5GxdE")).toBe(want);
    expect(videoThumbnailUrl("https://youtube.com/shorts/i1IVak5GxdE")).toBe(want);
  });

  it("gives none for Vimeo and other links", () => {
    expect(videoThumbnailUrl("https://vimeo.com/76979871")).toBeNull();
    expect(videoThumbnailUrl("https://example.com/reel.mp4")).toBeNull();
  });
});
