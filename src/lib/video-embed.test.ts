import { describe, expect, it } from "vitest";
import { isTallVideo, thumbnailLookup, videoEmbedUrl, videoThumbnailUrl } from "./video-embed";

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

  it("plays Instagram reels, posts and TV links", () => {
    expect(videoEmbedUrl("https://www.instagram.com/reel/C9xYz_Ab-12/?igsh=abc")).toBe(
      "https://www.instagram.com/reel/C9xYz_Ab-12/embed",
    );
    expect(videoEmbedUrl("https://instagram.com/p/C9xYz_Ab-12/")).toBe(
      "https://www.instagram.com/p/C9xYz_Ab-12/embed",
    );
    expect(videoEmbedUrl("https://www.instagram.com/reels/C9xYz_Ab-12/")).toBe(
      "https://www.instagram.com/reel/C9xYz_Ab-12/embed",
    );
    expect(videoEmbedUrl("https://www.instagram.com/tv/C9xYz_Ab-12")).toBe(
      "https://www.instagram.com/tv/C9xYz_Ab-12/embed",
    );
    // Links copied from a profile carry the account name first.
    expect(videoEmbedUrl("https://www.instagram.com/some.creator/reel/C9xYz_Ab-12/")).toBe(
      "https://www.instagram.com/reel/C9xYz_Ab-12/embed",
    );
  });

  it("plays TikTok video links", () => {
    expect(videoEmbedUrl("https://www.tiktok.com/@some.creator/video/7301234567890123456?lang=en")).toBe(
      "https://www.tiktok.com/player/v1/7301234567890123456",
    );
    expect(videoEmbedUrl("https://m.tiktok.com/v/7301234567890123456.html")).toBe(
      "https://www.tiktok.com/player/v1/7301234567890123456",
    );
  });

  it("leaves Instagram and TikTok links that are not one video as links", () => {
    expect(videoEmbedUrl("https://www.instagram.com/some.creator/")).toBeNull();
    // A share link hides the video number, and finding it needs TikTok's server.
    expect(videoEmbedUrl("https://vm.tiktok.com/ZMabc123/")).toBeNull();
    expect(videoEmbedUrl("https://www.tiktok.com/@some.creator")).toBeNull();
    expect(videoEmbedUrl("https://instagram.com.evil.example/reel/C9xYz_Ab-12/")).toBeNull();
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

  it("asks this site's own lookup for Vimeo, Instagram and TikTok", () => {
    const via = (l: string) => `/api/video-thumbnail?url=${encodeURIComponent(l)}`;
    for (const l of [
      "https://vimeo.com/76979871",
      "https://www.instagram.com/reel/C9xYz_Ab-12/",
      "https://www.tiktok.com/@a/video/7301234567890123456",
    ]) {
      expect(videoThumbnailUrl(l)).toBe(via(l));
    }
  });

  it("gives none for other links", () => {
    expect(videoThumbnailUrl("https://example.com/reel.mp4")).toBeNull();
    expect(videoThumbnailUrl("https://vm.tiktok.com/ZMabc123/")).toBeNull();
  });
});

describe("isTallVideo", () => {
  it("is tall for Instagram and TikTok, wide for the rest", () => {
    expect(isTallVideo("https://www.instagram.com/reel/C9xYz_Ab-12/")).toBe(true);
    expect(isTallVideo("https://www.tiktok.com/@a/video/7301234567890123456")).toBe(true);
    expect(isTallVideo("https://www.youtube.com/watch?v=i1IVak5GxdE")).toBe(false);
    expect(isTallVideo("https://vimeo.com/76979871")).toBe(false);
  });
});

describe("thumbnailLookup", () => {
  it("asks Vimeo's public lookup with a clean link", () => {
    expect(thumbnailLookup("https://vimeo.com/76979871?share=copy", undefined)).toEqual({
      endpoint: "https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F76979871&width=640",
      seconds: 86400,
    });
  });

  it("asks TikTok's public lookup, briefly, since its pictures expire", () => {
    expect(thumbnailLookup("https://www.tiktok.com/@some.creator/video/7301234567890123456?lang=en", undefined)).toEqual({
      endpoint:
        "https://www.tiktok.com/oembed?url=https%3A%2F%2Fwww.tiktok.com%2F%40some.creator%2Fvideo%2F7301234567890123456",
      seconds: 21600,
    });
  });

  it("asks Meta for Instagram only when there is a key", () => {
    const link = "https://www.instagram.com/some.creator/reel/C9xYz_Ab-12/?igsh=x";
    expect(thumbnailLookup(link, undefined)).toBeNull();
    expect(thumbnailLookup(link, "")).toBeNull();
    expect(thumbnailLookup(link, "app|secret")).toEqual({
      endpoint:
        "https://graph.facebook.com/v21.0/instagram_oembed?url=https%3A%2F%2Fwww.instagram.com%2Freel%2FC9xYz_Ab-12%2F&fields=thumbnail_url&access_token=app%7Csecret",
      seconds: 21600,
    });
  });

  it("refuses anything the parsers do not recognise, so it cannot fetch other sites", () => {
    expect(thumbnailLookup("https://internal.example/admin", "k")).toBeNull();
    expect(thumbnailLookup("https://www.youtube.com/watch?v=i1IVak5GxdE", "k")).toBeNull();
    expect(thumbnailLookup("https://vm.tiktok.com/ZMabc123/", "k")).toBeNull();
    expect(thumbnailLookup("not a link", "k")).toBeNull();
  });
});
