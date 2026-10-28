import type { UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { controlClass, Field } from "./controls";

export function AnimationSettings({ id, settings, setSettings }: {
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
}) {
  const setNumber = (key: string, value: string) => setSettings({ [key]: Number(value) });
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const number = (key: string, fallback: number) => Number(settings[key] ?? fallback);
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "gif-maker") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Frame delay"><select className={controlClass} value={number("delay", 250)} onChange={(event) => setNumber("delay", event.target.value)}><option value="100">Fast · 100 ms</option><option value="250">Medium · 250 ms</option><option value="500">Slow · 500 ms</option></select></Field>
    <Field label="Palette colors"><select className={controlClass} value={number("colors", 128)} onChange={(event) => setNumber("colors", event.target.value)}><option value="64">64 · smaller</option><option value="128">128 · balanced</option><option value="256">256 · more color</option></select></Field>
    <Field label="Frame width (px)"><select className={controlClass} value={number("width", 320)} onChange={(event) => setNumber("width", event.target.value)}><option value="240">240</option><option value="320">320</option><option value="480">480</option></select></Field>
    <Field label="Playback"><select className={controlClass} value={string("loop", "infinite")} onChange={(event) => setString("loop", event.target.value)}><option value="once">Play once</option><option value="3">Play 3 times</option><option value="infinite">Loop continuously</option></select></Field>
    <p className="self-end text-xs leading-5 text-[var(--sit-muted)]">Photos are fit to a shared frame. GIF uses a limited color palette.</p>
  </div>;

  if (id === "video-to-gif") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Start (seconds)"><input className={controlClass} type="number" min="0" step="0.1" value={number("start", 0)} onChange={(event) => setNumber("start", event.target.value)} /></Field>
    <Field label="End (seconds)"><input className={controlClass} type="number" min="0.1" step="0.1" value={number("end", 5)} onChange={(event) => setNumber("end", event.target.value)} /></Field>
    <Field label="Frames per second"><select className={controlClass} value={number("fps", 8)} onChange={(event) => setNumber("fps", event.target.value)}><option value="4">4 · smaller</option><option value="8">8 · balanced</option><option value="12">12 · smoother</option></select></Field>
    <Field label="Frame width"><select className={controlClass} value={number("width", 320)} onChange={(event) => setNumber("width", event.target.value)}><option value="240">240 px</option><option value="320">320 px</option><option value="480">480 px</option></select></Field>
    <p className="text-xs leading-5 text-[var(--sit-muted)] sm:col-span-2">Local video decoding is browser-dependent. Choose an MP4 or WebM under 100 MB and a clip up to 10 seconds or 60 frames. The sampled output is limited to 12 megapixels to protect device memory.</p>
  </div>;

  if (id === "compress-gif") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Maximum colors"><select className={controlClass} value={number("colors", 256)} onChange={(event) => setNumber("colors", event.target.value)}><option value="32">32 · smaller</option><option value="64">64</option><option value="96">96</option><option value="256">256 · preserve palette range</option></select></Field>
    <Field label="Scale"><select className={controlClass} value={number("scale", 1)} onChange={(event) => setNumber("scale", event.target.value)}><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100% · keep dimensions</option></select></Field>
    <p className="text-xs leading-5 text-[var(--sit-muted)] sm:col-span-2">Source frame delays, transparency, and playback behavior are retained. GIFs are limited to 8 MB, 120 frames, a 4 MP canvas, and 12 MP of decoded frame work.</p>
  </div>;

  return null;
}
