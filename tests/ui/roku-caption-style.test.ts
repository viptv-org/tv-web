import { expect, it } from "vitest";
import { nativeCaptionStyle } from "../../roku/src/roku/caption-style";
it("maps profile caption colors, transparency and supported native sizes", () => {
  expect(nativeCaptionStyle({ font_scale: .8, text_color: "#ffff00", background_color: "#00000000" })).toMatchObject({ "Text/Size": "Small", "Text/Color": "Yellow", "Text/Effect": "Uniform", "Background/Opacity": "Off" });
  expect(nativeCaptionStyle({ font_scale: 1 })).toMatchObject({ "Text/Size": "Medium", "Text/Effect": "Uniform" });
  expect(nativeCaptionStyle({ font_scale: 1.25, background_color: "#80000000" })).toMatchObject({ "Text/Size": "Large", "Text/Effect": "None", "Background/Opacity": "50%" });
  expect(nativeCaptionStyle({ background_color: "#BF000000" })).toMatchObject({ "Text/Effect": "None", "Background/Opacity": "75%" });
});
it("maps the profile edge style onto Text/Effect without promising position", () => {
  expect(nativeCaptionStyle({ edge_style: "outline" })).toMatchObject({ "Text/Effect": "Uniform" });
  expect(nativeCaptionStyle({ edge_style: "outline", background_color: "#CC000000" })).toMatchObject({ "Text/Effect": "Uniform", "Background/Opacity": "75%" });
  expect(nativeCaptionStyle({ edge_style: "shadow" })).toMatchObject({ "Text/Effect": "ShadowRight" });
  expect(nativeCaptionStyle({ edge_style: "shadow", background_color: "#CC000000" })).toMatchObject({ "Text/Effect": "ShadowRight", "Background/Opacity": "75%" });
  expect(nativeCaptionStyle({ edge_style: "none" })).toMatchObject({ "Text/Effect": "None" });
  expect(nativeCaptionStyle({ edge_style: "auto", background_color: "#000000" })).toMatchObject({ "Text/Effect": "None" });
  expect(nativeCaptionStyle({ edge_style: "glow", lift: 20 })).toMatchObject({ "Text/Effect": "Uniform" });
  expect(nativeCaptionStyle({ edge_style: "shadow", lift: 20 })).not.toHaveProperty("Position");
});
it("asks for an edge for every unreadable or transparent background and none for a box", () => {
  for (const value of ["#00FFFFFF", "rgba(0,0,0,0)", "transparent", "", "not-a-colour"])
    expect(nativeCaptionStyle({ background_color: value }), value).toMatchObject({ "Text/Effect": "Uniform", "Background/Opacity": "Off" });
  for (const value of ["#CC000000", "#000000CC", "#000000", "rgba(11,11,12,.78)"])
    expect(nativeCaptionStyle({ background_color: value }), value).toMatchObject({ "Text/Effect": value === "#000000CC" ? "Uniform" : "None" });
});
