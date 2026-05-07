"use client";

import { useEffect, useRef, useState } from "react";
import ReactCrop, { centerCrop, makeAspectCrop, type Crop, type PixelCrop } from "react-image-crop";
import { X, Check, RotateCw, Undo2, Trash2, ChevronLeft } from "lucide-react";
import "react-image-crop/dist/ReactCrop.css";

type Point = { x: number; y: number };
type Stroke = { color: string; width: number; points: Point[] };

type Props = {
  file: File | null;
  onConfirm: (file: File) => void;
  onCancel: () => void;
};

const COLORS = ['#C25E27', '#575A30', '#ffffff', '#1e1e1e'];
const COLOR_LABELS = ['Orange', 'Green', 'White', 'Black'];

export default function ImageCropModal({ file, onConfirm, onCancel }: Props) {
  const [step, setStep] = useState<'crop' | 'draw'>('crop');

  // Crop step
  const [imgSrc, setImgSrc] = useState('');
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Draw step
  const [drawImgSrc, setDrawImgSrc] = useState('');
  const [drawImgFile, setDrawImgFile] = useState<File | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);
  // strokeCount exists only to trigger re-renders for button enable/disable states
  const [strokeCount, setStrokeCount] = useState(0);
  const drawImgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const isDrawingRef = useRef(false);

  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!file) { resetAll(); return; }
    const reader = new FileReader();
    reader.onload = () => setImgSrc(reader.result as string);
    reader.readAsDataURL(file);
  }, [file]);

  const resetAll = () => {
    setImgSrc(''); setCrop(undefined); setCompletedCrop(null);
    setStep('crop'); setDrawImgSrc(''); setDrawImgFile(null);
    strokesRef.current = []; currentStrokeRef.current = null;
    setStrokeCount(0);
  };

  // iOS-safe scroll lock
  useEffect(() => {
    if (!file) return;
    const y = window.scrollY;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${y}px`;
    document.body.style.width = '100%';
    return () => {
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo(0, y);
    };
  }, [file]);

  // ── Crop helpers ───────────────────────────────────────────────────────────

  const onCropImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerCrop(makeAspectCrop({ unit: '%', width: 90 }, width / height, width, height), width, height));
  };

  const resetCrop = () => {
    if (!imgRef.current) return;
    const { width, height } = imgRef.current;
    setCrop(centerCrop(makeAspectCrop({ unit: '%', width: 90 }, width / height, width, height), width, height));
  };

  const goToDraw = async () => {
    if (!file || !imgRef.current) return;
    setProcessing(true);
    try {
      const image = imgRef.current;
      const px = completedCrop;
      const scaleX = image.naturalWidth / image.width;
      const scaleY = image.naturalHeight / image.height;
      const isFullCrop = !px || (px.width >= image.width - 1 && px.height >= image.height - 1 && px.x <= 1 && px.y <= 1);

      let resultFile = file;
      let resultUrl = imgSrc;

      if (!isFullCrop) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const w = Math.round(px.width * scaleX);
        const h = Math.round(px.height * scaleY);
        canvas.width = w; canvas.height = h;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, px.x * scaleX, px.y * scaleY, px.width * scaleX, px.height * scaleY, 0, 0, w, h);
        const mime = file.type.startsWith('image/') ? file.type : 'image/jpeg';
        const blob: Blob = await new Promise(r => canvas.toBlob(b => r(b!), mime, 0.92));
        const ext = mime.split('/')[1].replace('jpeg', 'jpg');
        resultFile = new File([blob], file.name.replace(/\.[^.]+$/, '') + `-cropped.${ext}`, { type: mime });
        resultUrl = URL.createObjectURL(blob);
      }

      strokesRef.current = [];
      setStrokeCount(0);
      setDrawImgFile(resultFile);
      setDrawImgSrc(resultUrl);
      setStep('draw');
    } catch {
      setDrawImgFile(file);
      setDrawImgSrc(imgSrc);
      setStep('draw');
    } finally {
      setProcessing(false);
    }
  };

  // ── Draw helpers ───────────────────────────────────────────────────────────

  // Called when the draw image loads — syncs canvas pixel dimensions to display size
  const syncCanvas = () => {
    const img = drawImgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const { width, height } = img.getBoundingClientRect();
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    redrawAll();
  };

  const redrawAll = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokesRef.current) paintStroke(ctx, s);
  };

  const paintStroke = (ctx: CanvasRenderingContext2D, stroke: Stroke) => {
    if (!stroke.points.length) return;
    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (stroke.points.length === 1) {
      ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
      ctx.fillStyle = stroke.color;
      ctx.fill();
    } else {
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      ctx.stroke();
    }
  };

  const canvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    isDrawingRef.current = true;
    currentStrokeRef.current = { color: activeColor, width: 4, points: [canvasPoint(e)] };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    const pt = canvasPoint(e);
    const s = currentStrokeRef.current;
    const prev = s.points[s.points.length - 1];
    s.points.push(pt);
    // Paint incrementally rather than redrawing the whole canvas every frame
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    isDrawingRef.current = false;
    strokesRef.current.push(currentStrokeRef.current);
    currentStrokeRef.current = null;
    setStrokeCount(c => c + 1);
  };

  const undo = () => {
    strokesRef.current.pop();
    setStrokeCount(c => Math.max(0, c - 1));
    redrawAll();
  };

  const clearAll = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redrawAll();
  };

  const confirmDraw = async () => {
    if (!drawImgFile) return;
    if (strokesRef.current.length === 0) { onConfirm(drawImgFile); return; }
    setProcessing(true);
    try {
      const displayImg = drawImgRef.current!;
      const displayCanvas = canvasRef.current!;
      const sx = displayImg.naturalWidth / displayCanvas.width;
      const sy = displayImg.naturalHeight / displayCanvas.height;

      const out = document.createElement('canvas');
      out.width = displayImg.naturalWidth;
      out.height = displayImg.naturalHeight;
      const ctx = out.getContext('2d')!;
      ctx.drawImage(displayImg, 0, 0);

      for (const s of strokesRef.current) {
        paintStroke(ctx, {
          ...s,
          width: s.width * Math.max(sx, sy),
          points: s.points.map(p => ({ x: p.x * sx, y: p.y * sy })),
        });
      }

      const mime = drawImgFile.type.startsWith('image/') ? drawImgFile.type : 'image/jpeg';
      const blob: Blob = await new Promise(r => out.toBlob(b => r(b!), mime, 0.92));
      const ext = mime.split('/')[1].replace('jpeg', 'jpg');
      onConfirm(new File([blob], drawImgFile.name.replace(/\.[^.]+$/, '') + `-annotated.${ext}`, { type: mime }));
    } catch {
      onConfirm(drawImgFile);
    } finally {
      setProcessing(false);
    }
  };

  if (!file) return null;

  const iconBtn = (extra?: React.CSSProperties): React.CSSProperties => ({
    background: 'none', border: 'none', color: 'white', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    width: '44px', height: '44px', ...extra,
  });

  // ── Crop step ──────────────────────────────────────────────────────────────

  if (step === 'crop') {
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)', zIndex: 200, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', color: 'white', flexShrink: 0 }}>
          <button onClick={onCancel} disabled={processing} style={iconBtn()} aria-label="Cancel"><X size={24} /></button>
          <span style={{ fontSize: '15px', fontWeight: 600 }}>Crop</span>
          <button onClick={resetCrop} disabled={processing} style={iconBtn()} aria-label="Reset crop"><RotateCw size={20} /></button>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px', overflow: 'hidden', minHeight: 0 }}>
          {imgSrc && (
            <ReactCrop crop={crop} onChange={(_, pc) => setCrop(pc)} onComplete={c => setCompletedCrop(c)} keepSelection>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={imgRef} src={imgSrc} alt="Crop" onLoad={onCropImageLoad} style={{ maxWidth: '100%', maxHeight: 'calc(100vh - 180px)', display: 'block' }} />
            </ReactCrop>
          )}
        </div>
        <div style={{ display: 'flex', gap: '12px', padding: '16px', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))', flexShrink: 0 }}>
          <button onClick={onCancel} disabled={processing} style={{ flex: 1, minHeight: '48px', background: 'transparent', color: 'white', border: '1px solid rgba(255,255,255,0.4)', borderRadius: '10px', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>
            Cancel
          </button>
          <button onClick={goToDraw} disabled={processing} style={{ flex: 2, minHeight: '48px', background: 'var(--accent-rust)', color: 'white', border: 'none', borderRadius: '10px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: processing ? 0.6 : 1 }}>
            {processing ? 'Processing…' : 'Next →'}
          </button>
        </div>
      </div>
    );
  }

  // ── Draw step ──────────────────────────────────────────────────────────────

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#111', zIndex: 200, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', color: 'white', flexShrink: 0 }}>
        <button
          onClick={() => { setStep('crop'); strokesRef.current = []; setStrokeCount(0); }}
          disabled={processing}
          style={iconBtn()}
          aria-label="Back to crop"
        >
          <ChevronLeft size={24} />
        </button>
        <span style={{ fontSize: '15px', fontWeight: 600 }}>Draw</span>
        <div style={{ display: 'flex' }}>
          <button onClick={undo} disabled={strokeCount === 0 || processing} style={iconBtn({ opacity: strokeCount === 0 ? 0.3 : 1 })} aria-label="Undo"><Undo2 size={20} /></button>
          <button onClick={clearAll} disabled={strokeCount === 0 || processing} style={iconBtn({ opacity: strokeCount === 0 ? 0.3 : 1 })} aria-label="Clear all"><Trash2 size={18} /></button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px', overflow: 'hidden', minHeight: 0 }}>
        {drawImgSrc && (
          <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', maxHeight: 'calc(100vh - 220px)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={drawImgRef}
              src={drawImgSrc}
              alt="Annotate"
              onLoad={syncCanvas}
              style={{ maxWidth: '100%', maxHeight: 'calc(100vh - 220px)', display: 'block', userSelect: 'none', pointerEvents: 'none' }}
            />
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
            />
          </div>
        )}
      </div>

      <div style={{ flexShrink: 0, padding: '12px 16px', paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', marginBottom: '14px' }}>
          {COLORS.map((c, i) => (
            <button
              key={c}
              onClick={() => setActiveColor(c)}
              aria-label={COLOR_LABELS[i]}
              style={{
                width: '36px', height: '36px', borderRadius: '50%',
                background: c, cursor: 'pointer', padding: 0,
                border: activeColor === c ? '3px solid white' : '2px solid rgba(255,255,255,0.25)',
                boxShadow: activeColor === c ? '0 0 0 2px rgba(255,255,255,0.7)' : 'none',
                transform: activeColor === c ? 'scale(1.15)' : 'scale(1)',
                transition: 'all 0.15s',
              }}
            />
          ))}
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={onCancel} disabled={processing} style={{ flex: 1, minHeight: '48px', background: 'transparent', color: 'white', border: '1px solid rgba(255,255,255,0.4)', borderRadius: '10px', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>
            Cancel
          </button>
          <button onClick={confirmDraw} disabled={processing} style={{ flex: 2, minHeight: '48px', background: 'var(--accent-rust)', color: 'white', border: 'none', borderRadius: '10px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: processing ? 0.6 : 1 }}>
            <Check size={18} />
            {processing ? 'Processing…' : 'Use this'}
          </button>
        </div>
      </div>
    </div>
  );
}
