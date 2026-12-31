import { useEffect, useRef, useState } from "react";
import { Select } from "../ui";
import { messageOf } from "./agentStore";

/** Served by this computer; the picture is measured in this window and never leaves it. */
const FILES = "/api/agent/face";
const CAMERA = "studio-camera";

interface Net {
  loadFromUri: (uri: string) => Promise<void>;
}
interface FaceTask {
  withFaceLandmarks: () => {
    withFaceDescriptor: () => Promise<{ descriptor: Float32Array } | undefined>;
  };
}
interface FaceApi {
  nets: { tinyFaceDetector: Net; faceLandmark68Net: Net; faceRecognitionNet: Net };
  TinyFaceDetectorOptions: new (options: { inputSize: number; scoreThreshold: number }) => object;
  detectSingleFace: (video: HTMLVideoElement, options: object) => FaceTask;
}

let library: Promise<FaceApi> | null = null;
function loadLibrary(): Promise<FaceApi> {
  library ??= (async () => {
    const address = `${FILES}/face-api.esm.js`;
    const api = (await import(/* @vite-ignore */ address)) as FaceApi;
    const { tinyFaceDetector, faceLandmark68Net, faceRecognitionNet } = api.nets;
    await Promise.all(
      [tinyFaceDetector, faceLandmark68Net, faceRecognitionNet].map((net) =>
        net.loadFromUri(FILES),
      ),
    );
    return api;
  })();
  library.catch(() => (library = null));
  return library;
}

/** Shows the camera and hands over the numbers of each face it sees, until `onFace` answers true. */
export function FaceCamera({ onFace }: { onFace: (face: number[]) => Promise<boolean> }) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef(onFace);
  latest.current = onFace;
  const [device, setDevice] = useState(() => localStorage.getItem(CAMERA) ?? "");
  const [cameras, setCameras] = useState<{ value: string; label: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    const watch = async () => {
      setError(null);
      const wanted = device ? { deviceId: { ideal: device } } : true;
      stream = await navigator.mediaDevices.getUserMedia({ video: wanted });
      const element = video.current;
      if (stopped || !element) return stream.getTracks().forEach((track) => track.stop());
      element.srcObject = stream;
      await element.play();
      const found = await navigator.mediaDevices.enumerateDevices();
      setCameras(
        found
          .filter(({ kind }) => kind === "videoinput")
          .map(({ deviceId, label }) => ({ value: deviceId, label })),
      );
      const api = await loadLibrary();
      const options = new api.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.6 });
      setReady(true);
      while (!stopped) {
        const seen = await api
          .detectSingleFace(element, options)
          .withFaceLandmarks()
          .withFaceDescriptor();
        if (!stopped && seen && (await latest.current([...seen.descriptor]))) return;
        await new Promise((next) => setTimeout(next, 300));
      }
    };
    watch().catch((failure) => {
      if (!stopped) setError(messageOf(failure));
    });
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [device]);

  return (
    <div className="flex flex-col gap-2">
      <video
        ref={video}
        muted
        playsInline
        className="aspect-video w-full -scale-x-100 rounded-md bg-black object-cover"
      />
      {cameras.length > 1 && (
        <Select
          label="Camera"
          value={device || cameras[0].value}
          options={cameras}
          onCommit={(next) => {
            localStorage.setItem(CAMERA, next);
            setDevice(next);
          }}
        />
      )}
      {error ? (
        <>
          <p className="text-step-12 text-danger-ink">The camera could not be used.</p>
          <p className="text-step-11 text-text-2" data-no-translate>
            {error}
          </p>
        </>
      ) : (
        <p className="text-step-12 text-text-2">
          {ready ? "Look at the camera." : "Starting the camera…"}
        </p>
      )}
    </div>
  );
}
