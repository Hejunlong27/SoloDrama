import jrpgFantasyCg from "@/assets/stylePreviews/jrpgFantasyCg.webp";
import guoman3dSemiRealistic from "@/assets/stylePreviews/guoman3dSemiRealistic.webp";
import ghibli from "@/assets/stylePreviews/ghibli.webp";
import costumeIdolSoftLight from "@/assets/stylePreviews/costumeIdolSoftLight.webp";
import americanStreetActionCartoon from "@/assets/stylePreviews/americanStreetActionCartoon.webp";
import experimentalJapaneseAnime from "@/assets/stylePreviews/experimentalJapaneseAnime.webp";
import soulslikeGameArt from "@/assets/stylePreviews/soulslikeGameArt.webp";
import xianxiaFantasy from "@/assets/stylePreviews/xianxiaFantasy.webp";
import surrealCinema from "@/assets/stylePreviews/surrealCinema.webp";
import americanSatiricalFamilyCartoon from "@/assets/stylePreviews/americanSatiricalFamilyCartoon.webp";
import latinAmericanMagicRealism from "@/assets/stylePreviews/latinAmericanMagicRealism.webp";
import americanRetroCinema from "@/assets/stylePreviews/americanRetroCinema.webp";

export const stylePreviewImages: Record<string, string> = {
  "jrpg-fantasy-cg": jrpgFantasyCg,
  "3d-semi-realistic-guoman": guoman3dSemiRealistic,
  "ghibli": ghibli,
  "costume-idol-soft-light": costumeIdolSoftLight,
  "american-street-action-cartoon": americanStreetActionCartoon,
  "experimental-japanese-anime": experimentalJapaneseAnime,
  "soulslike-game-art": soulslikeGameArt,
  "xianxia-fantasy": xianxiaFantasy,
  "surreal-cinema": surrealCinema,
  "american-satirical-family-cartoon": americanSatiricalFamilyCartoon,
  "latin-american-magic-realism": latinAmericanMagicRealism,
  "american-retro-cinema": americanRetroCinema,
};

export const stylePreviewPalettes: Record<string, [string, string, string]> = {
  "jrpg-fantasy-cg": ["#27344b", "#8fc6e8", "#f3d6a2"],
  "3d-semi-realistic-guoman": ["#3a2a32", "#b17f70", "#f0c9ab"],
  "ghibli": ["#7fb8cf", "#d5e7bc", "#f2d38b"],
  "costume-idol-soft-light": ["#d9b7c5", "#f2dfd5", "#9e6b72"],
  "american-street-action-cartoon": ["#1d2a42", "#e85d48", "#f6c84c"],
  "experimental-japanese-anime": ["#20252f", "#d94f70", "#4ca7b8"],
  "soulslike-game-art": ["#1d211f", "#6c695d", "#c59a58"],
  "xianxia-fantasy": ["#dfeaf0", "#7ea6ad", "#d4b06a"],
  "surreal-cinema": ["#1f2430", "#7e6ca8", "#e1b56a"],
  "american-satirical-family-cartoon": ["#f2ca62", "#e98d52", "#6e9d9b"],
  "latin-american-magic-realism": ["#4b7f58", "#e6a33e", "#b74f52"],
  "american-retro-cinema": ["#523f34", "#c59c66", "#e8d7b3"],
};

const groupFallbackPalettes: Record<string, string[]> = {
  realistic: ["#496479", "#786657"],
  "3d-special": ["#6f5c8f", "#456b77"],
  "2d": ["#8b5d67", "#4e7064"],
  custom: ["#69707c"],
};

export function stylePreviewStyle(key: string, groupKey = "", index = 0): Record<string, string> {
  const palette = stylePreviewPalettes[key] ?? (() => {
    const colors = groupFallbackPalettes[groupKey] ?? groupFallbackPalettes.custom!;
    const first = colors[index % colors.length] ?? "#69707c";
    const second = colors[(index + 1) % colors.length] ?? "#8c93a0";
    return [first, second, "#f1f3f7"] as [string, string, string];
  })();
  return {
    "--stylePreviewStart": palette[0],
    "--stylePreviewMid": palette[1],
    "--stylePreviewAccent": palette[2],
  };
}