import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "SafeImageTools results", version: "1.0.0" }, {});
const root = document.getElementById("results");
const status = document.getElementById("status");

function render(result) {
  if (result.isError) {
    status.textContent = result.content?.find((item) => item.type === "text")?.text ?? "The image could not be processed.";
    root.replaceChildren();
    return;
  }
  const data = result.structuredContent;
  if (!data || data.status !== "ready") return;
  status.textContent = "";
  root.replaceChildren();
  for (const output of data.outputs ?? [data]) {
    const card = document.createElement("section");
    const image = document.createElement("img");
    image.src = output.output_url;
    image.alt = output.output_file_name;
    image.onerror = () => { status.textContent = "Preview unavailable. You can still try downloading the file."; };
    const name = document.createElement("p");
    name.textContent = output.output_file_name;
    const details = document.createElement("small");
    details.textContent = `${output.width} × ${output.height} · ${Math.ceil(output.bytes / 1024)} KB`;
    const button = document.createElement("button");
    button.textContent = "Download file";
    button.onclick = async () => {
      button.disabled = true;
      status.textContent = "";
      try {
        if (app.getHostCapabilities()?.downloadFile) {
          const response = await app.downloadFile({ contents: [{
            type: "resource_link", uri: output.download_url,
            name: output.output_file_name, mimeType: output.output_mime_type,
          }] });
          if (response.isError) status.textContent = "Download cancelled or unavailable. Please try again.";
        } else {
          await app.openLink({ url: output.download_url });
        }
      } catch {
        status.textContent = "Download unavailable. Please try again.";
      } finally {
        button.disabled = false;
      }
    };
    card.append(image, name, details, button);
    root.append(card);
  }
}

// Register before connecting so the initial result cannot race the handshake.
app.ontoolresult = render;
app.ontoolcancelled = () => { status.textContent = "Image processing cancelled."; };
app.connect().catch(() => { status.textContent = "Could not connect the preview. Use the file link in the conversation."; });
