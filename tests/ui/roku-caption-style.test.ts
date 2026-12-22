import { expect, it } from "vitest";
import { nativeCaptionStyle } from "../../roku/src/roku/caption-style";
it("maps profile caption colors, transparency and supported native sizes", () => {
  expect(nativeCaptionStyle({ font_scale: .8, text_color: "#ffff00", background_color: "#00000000" })).toMatchObject({ "Text/Size": "Small", "Text/Color": "Yellow", "Text/Effect": "Uniform", "Background/Opacity": "Off" });
  expect(nativeCaptionStyle({ font_scale: 1 })).toMatchObject({ "Text/Size": "Medium", "Text/Effect": "Uniform" });
  expect(nativeCaptionStyle({ font_scale: 1.25, background_color: "#00000080" })).toMatchObject({ "Text/Size": "Large", "Text/Effect": "None", "Background/Opacity": "50%" });
});
it("asks for an edge for every unreadable or transparent background and none for a box", () => {
  for (const value of ["#FFFFFF00", "rgba(0,0,0,0)", "transparent", "", "not-a-colour"])
    expect(nativeCaptionStyle({ background_color: value }), value).toMatchObject({ "Text/Effect": "Uniform", "Background/Opacity": "Off" });
  for (const value of ["#000000CC", "#000000", "rgba(11,11,12,.78)"])
    expect(nativeCaptionStyle({ background_color: value }), value).toMatchObject({ "Text/Effect": "None" });
});
