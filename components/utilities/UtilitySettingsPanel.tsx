import type { UtilityImageFormat, UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { AnimationSettings } from "./AnimationSettings";
import { CompositionSettings } from "./CompositionSettings";
import { DeveloperSettings } from "./DeveloperSettings";
import { DocumentSettings } from "./DocumentSettings";
import { ImageSettings } from "./ImageSettings";
import { WatermarkSettings } from "./WatermarkSettings";

export function UtilitySettingsPanel({ locale, id, settings, setSettings, asset, setAsset, sourceFormats, sourceCount, sourceWidth, sourceHeight }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
  asset?: File | null;
  setAsset?: (asset: File | null) => void;
  sourceFormats?: UtilityImageFormat[] | null;
  sourceCount?: number;
  sourceWidth?: number;
  sourceHeight?: number;
}) {
  if (id === "watermark-image") return <WatermarkSettings locale={locale} settings={settings} setSettings={setSettings} asset={asset ?? null} setAsset={setAsset ?? (() => {})} />;
  if (["blur-face", "resize-cm-mm", "circle-crop", "resize-pixels-kb", "signature-resizer"].includes(id)) {
    return <ImageSettings locale={locale} id={id} settings={settings} setSettings={setSettings} sourceWidth={sourceWidth} sourceHeight={sourceHeight} />;
  }
  if (id === "photo-collage" || id === "combine-images") {
    return <CompositionSettings locale={locale} id={id} settings={settings} setSettings={setSettings} sourceFormats={sourceFormats} sourceCount={sourceCount} />;
  }
  if (id === "image-to-pdf" || id === "pdf-to-image" || id === "pdf-to-jpg" || id === "pdf-to-png") {
    return <DocumentSettings locale={locale} id={id} settings={settings} setSettings={setSettings} />;
  }
  if (["og-image-generator", "favicon-generator", "image-to-base64"].includes(id)) {
    return <DeveloperSettings locale={locale} id={id} settings={settings} setSettings={setSettings} />;
  }
  if (["gif-maker", "video-to-gif", "compress-gif"].includes(id)) {
    return <AnimationSettings locale={locale} id={id} settings={settings} setSettings={setSettings} />;
  }
  return <p className="text-sm leading-6 text-[var(--sit-muted)]">{locale === "fr" ? "Choisissez un fichier, puis vérifiez le résultat avant de le télécharger." : "Choose a file and review the output before downloading."}</p>;
}
