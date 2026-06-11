"use client";

import { Eraser, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { fmtDateTime } from "@/lib/format";

import { saveSignature } from "../actions";

export function SignaturePad({
  ticketId,
  initialSignedByName,
  initialCustomerRepName,
  signatureDataUrl,
  signedAt,
}: {
  ticketId: string;
  initialSignedByName: string;
  initialCustomerRepName: string;
  signatureDataUrl: string | null;
  /** ISO timestamp */
  signedAt: string | null;
}) {
  const [signedByName, setSignedByName] = useState(initialSignedByName);
  const [customerRepName, setCustomerRepName] = useState(initialCustomerRepName);
  const [showPad, setShowPad] = useState(!signatureDataUrl);
  const [hasInk, setHasInk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Size the canvas for the device pixel ratio whenever the pad is shown.
  useEffect(() => {
    if (!showPad) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1e293b";
    }
    setHasInk(false);
  }, [showPad]);

  function pointFrom(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = pointFrom(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    // Draw a dot so single taps leave a mark.
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHasInk(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pointFrom(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function handlePointerUp() {
    drawingRef.current = false;
  }

  function handleClear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasInk(false);
  }

  function handleSave() {
    setError(null);
    if (!signedByName.trim()) {
      setError("Enter the signatory's name.");
      return;
    }
    if (!hasInk) {
      setError("Ask the customer representative to sign in the box first.");
      return;
    }
    const dataUrl = canvasRef.current?.toDataURL("image/png");
    if (!dataUrl) return;
    startTransition(async () => {
      const result = await saveSignature(ticketId, {
        dataUrl,
        signedByName: signedByName.trim(),
        customerRepName: customerRepName.trim(),
      });
      if (!result.ok) {
        setError(result.error);
      } else {
        setShowPad(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="card space-y-4 p-4">
      {signatureDataUrl && !showPad && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={signatureDataUrl}
            alt="Customer signature"
            className="h-24 w-auto max-w-full rounded-md border border-ink-200 bg-white"
          />
          <div className="flex flex-1 flex-wrap items-end justify-between gap-3">
            <div className="text-sm text-ink-600">
              <p className="font-medium text-ink-900">{initialSignedByName || "—"}</p>
              {initialCustomerRepName && (
                <p className="text-xs text-ink-500">Rep: {initialCustomerRepName}</p>
              )}
              <p className="text-xs text-ink-400">{fmtDateTime(signedAt)}</p>
            </div>
            <button type="button" className="btn-secondary" onClick={() => setShowPad(true)}>
              <PenLine className="h-4 w-4" />
              Replace signature
            </button>
          </div>
        </div>
      )}

      {showPad && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="customerRepName">
                Customer representative
              </label>
              <input
                id="customerRepName"
                type="text"
                className="input"
                placeholder="On-site company rep"
                value={customerRepName}
                onChange={(e) => setCustomerRepName(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="signedByName">
                Signed by
              </label>
              <input
                id="signedByName"
                type="text"
                className="input"
                placeholder="Name of the signatory"
                value={signedByName}
                onChange={(e) => setSignedByName(e.target.value)}
              />
            </div>
          </div>

          <div>
            <p className="label">Signature</p>
            <canvas
              ref={canvasRef}
              className="h-40 w-full touch-none rounded-md border border-dashed border-ink-300 bg-white"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
            <p className="mt-1 text-xs text-ink-400">
              Sign in the box above with a finger, stylus or mouse.
            </p>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {signatureDataUrl && (
              <button type="button" className="btn-secondary" onClick={() => setShowPad(false)}>
                Cancel
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={handleClear}>
              <Eraser className="h-4 w-4" />
              Clear
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleSave}
              disabled={isPending}
            >
              {isPending ? "Saving…" : "Save signature"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
