import { env, pipeline } from "@huggingface/transformers";

type WorkerRequest = {
  type: "remove";
  requestId: string;
  buffer: ArrayBuffer;
  mimeType: string;
};

type WorkerScope = {
  addEventListener: (type: "message", listener: (event: MessageEvent<WorkerRequest>) => void) => void;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};
type BackgroundRemovalImage = {
  width: number;
  height: number;
  toBlob: () => Promise<Blob>;
};
type BackgroundRemovalPipeline = (images: string | string[]) => Promise<BackgroundRemovalImage[]>;

const MODEL_ID = "Xenova/modnet";
const scope = self as unknown as WorkerScope;
let modelPromise: Promise<BackgroundRemovalPipeline> | null = null;

async function getModel(requestId: string): Promise<BackgroundRemovalPipeline> {
  if (!modelPromise) {
    env.allowLocalModels = false;
    modelPromise = pipeline("background-removal", MODEL_ID, {
      dtype: "uint8",
      progress_callback: (info: unknown) => {
        const details = info && typeof info === "object" ? info as { status?: string; progress?: number } : {};
        scope.postMessage({
          type: "progress",
          requestId,
          status: details.status,
          progress: details.status === "progress_total" ? details.progress : undefined,
          message: details.status === "ready" ? "AI model ready. Removing the backgroundâ€¦" : undefined,
        });
      },
    }) as unknown as Promise<BackgroundRemovalPipeline>;
  }
  return modelPromise;
}

scope.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (!request || request.type !== "remove") return;

  let inputUrl = "";
  try {
    scope.postMessage({ type: "progress", requestId: request.requestId, message: "Preparing your imageâ€¦" });
    const inputBlob = new Blob([request.buffer], { type: request.mimeType });
    inputUrl = URL.createObjectURL(inputBlob);

    const remover = await getModel(request.requestId);
    scope.postMessage({ type: "progress", requestId: request.requestId, message: "Removing the backgroundâ€¦" });
    const output = await remover([inputUrl]);
    const image = output[0];
    if (!image) throw new Error("The AI model did not return an image.");

    const png = await image.toBlob();
    const buffer = await png.arrayBuffer();
    scope.postMessage(
      { type: "success", requestId: request.requestId, buffer, width: image.width, height: image.height },
      [buffer],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Background removal failed.";
    scope.postMessage({ type: "error", requestId: request.requestId, message });
  } finally {
    if (inputUrl) URL.revokeObjectURL(inputUrl);
  }
});
