import { ArrowLeft, Camera } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import { createId } from '../data/defaults';
import {
  DEBUG_SAMPLE_IMAGES,
  DEBUG_SAMPLE_PHOTOS,
  type DebugSamplePhoto,
} from '../lib/debugConfig';
import { pairDominoEnds } from '../lib/dominoTileDetector';
import type { Translations } from '../lib/i18n';
import {
  detectDominoesUnified,
  extractScaledImageData,
} from '../lib/pipDetector';
import {
  computeTileScore,
  formatTileLabel,
  getMaxEndValue,
  recalculatePairedTiles,
  sumPairedTiles,
} from '../lib/tileRules';
import type {
  DetectedPip,
  DetectedTile,
  DominoSet,
  PairedDominoTile,
  PipDetectionResult,
  ShortcutRule,
  TeamConfig,
  TeamId,
  TileOverrideRule,
  TilePolarity,
} from '../types';

interface ScannerViewProps {
  teams: { teamA: TeamConfig; teamB: TeamConfig };
  activeTeamId: TeamId;
  dominoSet: DominoSet;
  doubleBlankValue: number;
  tileOverrides: TileOverrideRule[];
  defaultPolarity: TilePolarity;
  defaultSensitivity: number;
  shortcuts: ShortcutRule[];
  t: Translations;
  onClose: () => void;
  onSelectTeam: (teamId: TeamId) => void;
  onChangeDominoSet: (set: DominoSet) => void;
  onCommitScan: (
    points: number,
    unitCount: number,
    mode: 'tiles' | 'pips',
    bonusShortcut: ShortcutRule | null,
  ) => void;
  onUpdateScannerPrefs: (polarity: TilePolarity, sensitivity: number) => void;
}

export function ScannerView({
  teams,
  activeTeamId,
  dominoSet,
  doubleBlankValue,
  tileOverrides,
  defaultPolarity,
  defaultSensitivity,
  shortcuts,
  t,
  onClose,
  onSelectTeam,
  onChangeDominoSet,
  onCommitScan,
  onUpdateScannerPrefs,
}: ScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rawImageDataRef = useRef<ImageData | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [hasSnapshot, setHasSnapshot] = useState(false);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [snapshotSize, setSnapshotSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState<string>('');
  const [polarity, setPolarity] = useState<TilePolarity>(defaultPolarity);
  const [sensitivity, setSensitivity] = useState<number>(defaultSensitivity);
  const [detection, setDetection] = useState<PipDetectionResult | null>(null);
  const [pips, setPips] = useState<DetectedPip[]>([]);
  const [pairedTiles, setPairedTiles] = useState<PairedDominoTile[]>([]);
  const [onnxTiles, setOnnxTiles] = useState<DetectedTile[]>([]);
  const [overlayMode, setOverlayMode] = useState<'ends' | 'pips'>('ends');
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [selectedBonusId, setSelectedBonusId] = useState<string | null>(null);

  const maxEnd = getMaxEndValue(dominoSet);
  const endValues = Array.from({ length: maxEnd + 1 }, (_, i) => i);
  const selectedBonus =
    shortcuts.find((s) => s.id === selectedBonusId) ?? null;
  const selectedTile =
    pairedTiles.find((tile) => tile.id === selectedTileId) ?? null;

  // Keep tile scores synced if preset overrides or double-blank value change
  useEffect(() => {
    setPairedTiles((prev) =>
      recalculatePairedTiles(prev, doubleBlankValue, tileOverrides),
    );
  }, [doubleBlankValue, tileOverrides]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      stopCamera();
    };
  }, [stopCamera, onClose]);

  const runDetection = useCallback(
    async (pol: TilePolarity, sens: number, activeSet: DominoSet) => {
      const imgData = rawImageDataRef.current;
      if (!imgData) return;
      const result = await detectDominoesUnified(imgData, pol, sens);
      const paired = pairDominoEnds(
        imgData,
        result.pips,
        result.polarityUsed,
        activeSet,
        doubleBlankValue,
        tileOverrides,
      );
      setDetection(result);
      setPips(result.pips);
      setOnnxTiles(result.tiles ?? []);
      setPairedTiles(paired);
      setSelectedTileId(null);
      setOverlayMode(paired.length > 0 || (result.tiles?.length ?? 0) > 0 ? 'ends' : 'pips');
    },
    [doubleBlankValue, tileOverrides],
  );

  const startCamera = async () => {
    setCameraError(null);
    setHasSnapshot(false);
    setSnapshotUrl(null);
    setSnapshotSize(null);
    setDetection(null);
    setPips([]);
    setPairedTiles([]);
    setOnnxTiles([]);
    setSelectedTileId(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.cameraUnavailable);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorchSupported(Boolean(caps.torch));
      setCameraActive(true);
    } catch {
      setCameraError(t.cameraDenied);
      setCameraActive(false);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Torch unsupported
    }
  };

  const processCanvasSource = useCallback(
    async (
      source: CanvasImageSource,
      width: number,
      height: number,
      label: string,
    ) => {
      const { canvas, imageData } = extractScaledImageData(
        source,
        width,
        height,
        680,
      );
      rawImageDataRef.current = imageData;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setSnapshotUrl(dataUrl);
      setSnapshotSize({ width: canvas.width, height: canvas.height });
      setSnapshotLabel(label);
      setHasSnapshot(true);

      const result = await detectDominoesUnified(
        imageData,
        polarity,
        sensitivity,
      );
      const paired = pairDominoEnds(
        imageData,
        result.pips,
        result.polarityUsed,
        dominoSet,
        doubleBlankValue,
        tileOverrides,
      );
      setDetection(result);
      setPips(result.pips);
      setOnnxTiles(result.tiles ?? []);
      setPairedTiles(paired);
      setSelectedTileId(null);
      setOverlayMode(paired.length > 0 || (result.tiles?.length ?? 0) > 0 ? 'ends' : 'pips');
    },
    [polarity, sensitivity, dominoSet, doubleBlankValue, tileOverrides],
  );

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    processCanvasSource(
      video,
      video.videoWidth,
      video.videoHeight,
      t.liveCaptureLabel,
    );
    stopCamera();
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      stopCamera();
      processCanvasSource(img, img.naturalWidth, img.naturalHeight, file.name);
      URL.revokeObjectURL(objUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setCameraError(t.imageReadError);
    };
    img.src = objUrl;
    e.target.value = '';
  };

  const handlePolarityChange = (next: TilePolarity) => {
    setPolarity(next);
    onUpdateScannerPrefs(next, sensitivity);
    if (hasSnapshot) runDetection(next, sensitivity, dominoSet);
  };

  const handleSensitivityChange = (next: number) => {
    setSensitivity(next);
    onUpdateScannerPrefs(polarity, next);
    if (hasSnapshot) runDetection(polarity, next, dominoSet);
  };

  const handleDominoSetChange = (next: DominoSet) => {
    onChangeDominoSet(next);
    if (hasSnapshot) {
      runDetection(polarity, sensitivity, next);
    }
  };

  const handleOverlayClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!hasSnapshot) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    if (overlayMode === 'ends' && pairedTiles.length > 0) {
      const hit = pairedTiles.find((tile) => {
        const insideA =
          x >= tile.endA.x &&
          x <= tile.endA.x + tile.endA.width &&
          y >= tile.endA.y &&
          y <= tile.endA.y + tile.endA.height;
        const insideB =
          x >= tile.endB.x &&
          x <= tile.endB.x + tile.endB.width &&
          y >= tile.endB.y &&
          y <= tile.endB.y + tile.endB.height;
        return insideA || insideB;
      });
      setSelectedTileId(hit ? (hit.id === selectedTileId ? null : hit.id) : null);
      return;
    }

    // Raw pip tap-to-add / tap-to-remove mode
    const hitIndex = pips.findIndex((p) => {
      const dist = Math.hypot(p.x - x, p.y - y);
      return dist < Math.max(p.r * 1.4, 0.042);
    });

    if (hitIndex >= 0) {
      setPips((prev) => prev.filter((_, idx) => idx !== hitIndex));
    } else {
      const avgR =
        pips.length > 0
          ? pips.reduce((sum, p) => sum + p.r, 0) / pips.length
          : 0.025;
      setPips((prev) => [
        ...prev,
        {
          id: createId('manual-pip'),
          x,
          y,
          r: avgR,
          confidence: 1,
          manual: true,
        },
      ]);
    }
  };

  const handleUpdateTileEnd = (tileId: string, which: 'A' | 'B', value: number) => {
    setPairedTiles((prev) =>
      prev.map((tile) => {
        if (tile.id !== tileId) return tile;
        const nextA = which === 'A' ? value : tile.endA.value;
        const nextB = which === 'B' ? value : tile.endB.value;
        const scored = computeTileScore(
          nextA,
          nextB,
          doubleBlankValue,
          tileOverrides,
        );
        return {
          ...tile,
          endA: { ...tile.endA, value: nextA },
          endB: { ...tile.endB, value: nextB },
          defaultPoints: scored.defaultPoints,
          finalPoints: scored.finalPoints,
          overrideApplied: scored.overrideApplied,
        };
      }),
    );
  };

  const handleAddManualTile = () => {
    const scored = computeTileScore(0, 0, doubleBlankValue, tileOverrides);
    const newId = createId('manual-tile');
    setPairedTiles((prev) => [
      ...prev,
      {
        id: newId,
        orientation: 'H',
        endA: { id: `${newId}-a`, x: 0.4, y: 0.45, width: 0.1, height: 0.1, value: 0 },
        endB: { id: `${newId}-b`, x: 0.5, y: 0.45, width: 0.1, height: 0.1, value: 0 },
        dividerX: 0.5,
        dividerY: 0.5,
        defaultPoints: scored.defaultPoints,
        finalPoints: scored.finalPoints,
        overrideApplied: scored.overrideApplied,
        confidence: 1,
        manual: true,
      },
    ]);
    setSelectedTileId(newId);
    setOverlayMode('ends');
  };

  const handleRemoveTile = (tileId: string) => {
    setPairedTiles((prev) => prev.filter((tile) => tile.id !== tileId));
    if (selectedTileId === tileId) setSelectedTileId(null);
  };

  const handleLoadDebugSample = (sample: DebugSamplePhoto) => {
    if (!DEBUG_SAMPLE_IMAGES) return;
    stopCamera();
    setCameraError(null);
    const img = new Image();
    img.onload = () => {
      processCanvasSource(img, img.naturalWidth, img.naturalHeight, sample.label);
    };
    img.onerror = () => {
      setCameraError(t.imageReadError);
    };
    img.src = sample.src;
  };

  const handleClearSnapshot = () => {
    rawImageDataRef.current = null;
    setHasSnapshot(false);
    setSnapshotUrl(null);
    setSnapshotSize(null);
    setDetection(null);
    setPips([]);
    setPairedTiles([]);
    setOnnxTiles([]);
    setSelectedTileId(null);
    setSelectedBonusId(null);
  };

  const activeTeam = teams[activeTeamId];
  const usingPairedTiles = overlayMode === 'ends' && pairedTiles.length > 0;
  const tilePipTotal = onnxTiles.reduce((sum, tl) => sum + (tl.pipCount ?? 0), 0);
  const baseCount = usingPairedTiles
    ? sumPairedTiles(pairedTiles)
    : detection?.backend === 'onnx' && onnxTiles.length > 0 && tilePipTotal > 0
      ? tilePipTotal
      : pips.length;
  const unitCount = usingPairedTiles ? pairedTiles.length : pips.length;
  const totalWithBonus = baseCount + (selectedBonus ? selectedBonus.points : 0);

  return (
    <div
      className="scanner-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t.scanTitle}
    >
      <div className="scanner-header">
        <button
          type="button"
          className="back-btn"
          onClick={() => {
            stopCamera();
            onClose();
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t.backToTable}</span>
        </button>
        <span style={{ fontSize: 14, fontWeight: 700 }}>{t.scanTitle}</span>
        <span style={{ width: 52 }} aria-hidden="true" />
      </div>

      <div className="view-scroll" style={{ paddingBottom: 28 }}>
        {/* Target Team Switcher */}
        <div className="segmented two" style={{ marginBottom: 8 }}>
          {(['teamA', 'teamB'] as TeamId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`seg-btn ${activeTeamId === id ? 'active' : ''}`}
              onClick={() => onSelectTeam(id)}
            >
              {teams[id].name}
            </button>
          ))}
        </div>

        {/* Domino Set Switcher (Standard Double-6 / Cuban Double-9) */}
        <div className="segmented two" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`seg-btn ${dominoSet === 'double-6' ? 'active' : ''}`}
            style={{ height: 32, fontSize: 12 }}
            onClick={() => handleDominoSetChange('double-6')}
          >
            {t.double6Label} · {t.double6Hint}
          </button>
          <button
            type="button"
            className={`seg-btn ${dominoSet === 'double-9' ? 'active' : ''}`}
            style={{ height: 32, fontSize: 12 }}
            onClick={() => handleDominoSetChange('double-9')}
          >
            {t.double9Label} · {t.double9Hint}
          </button>
        </div>

        {/* Camera / Snapshot Stage (exact natural aspect ratio for zero overlay drift!) */}
        <div className="scanner-stage">
          <video
            ref={videoRef}
            className="scanner-video"
            playsInline
            muted
            style={{ display: cameraActive && !hasSnapshot ? 'block' : 'none' }}
          />

          {hasSnapshot && snapshotUrl && snapshotSize && (
            <div
              className="scanner-snapshot-fit"
              style={{
                aspectRatio: `${snapshotSize.width} / ${snapshotSize.height}`,
                width:
                  snapshotSize.width / snapshotSize.height >= 4 / 3
                    ? '100%'
                    : 'auto',
                height:
                  snapshotSize.width / snapshotSize.height >= 4 / 3
                    ? 'auto'
                    : '100%',
              }}
            >
              <img
                src={snapshotUrl}
                alt={t.scanTitle}
                className="scanner-canvas"
                draggable={false}
              />
              <div
                className="pip-overlay-layer"
                onClick={handleOverlayClick}
                role="button"
                aria-label={t.overlayAria}
              >
                {overlayMode === 'ends' &&
                  pairedTiles
                    .filter((tile) => !tile.manual)
                    .map((tile) => {
                      const isSelected = tile.id === selectedTileId;
                      return (
                        <div key={tile.id}>
                          {/* End A bounding box */}
                          <div
                            className={`end-box-overlay ${isSelected ? 'selected' : ''}`}
                            style={{
                              left: `${tile.endA.x * 100}%`,
                              top: `${tile.endA.y * 100}%`,
                              width: `${tile.endA.width * 100}%`,
                              height: `${tile.endA.height * 100}%`,
                            }}
                          >
                            <span className="end-value-badge tabular">
                              {tile.endA.value}
                            </span>
                          </div>
                          {/* End B bounding box */}
                          <div
                            className={`end-box-overlay ${isSelected ? 'selected' : ''}`}
                            style={{
                              left: `${tile.endB.x * 100}%`,
                              top: `${tile.endB.y * 100}%`,
                              width: `${tile.endB.width * 100}%`,
                              height: `${tile.endB.height * 100}%`,
                            }}
                          >
                            <span className="end-value-badge tabular">
                              {tile.endB.value}
                            </span>
                          </div>
                          {/* Subtle divider pairing bar linking both ends */}
                          <div
                            className="tile-pair-line"
                            style={{
                              left: `${tile.dividerX * 100}%`,
                              top: `${tile.dividerY * 100}%`,
                              width:
                                tile.orientation === 'V' ? '20px' : '3px',
                              height:
                                tile.orientation === 'V' ? '3px' : '20px',
                            }}
                          />
                        </div>
                      );
                    })}

                {overlayMode === 'ends' &&
                  onnxTiles.map((tile, idx) => (
                    <div
                      key={`onnx-${idx}`}
                      className="end-box-overlay"
                      style={{
                        left: `${(tile.x - tile.width / 2) * 100}%`,
                        top: `${(tile.y - tile.height / 2) * 100}%`,
                        width: `${tile.width * 100}%`,
                        height: `${tile.height * 100}%`,
                      }}
                    >
                      <span className="end-value-badge tabular">
                        {tile.label}
                      </span>
                    </div>
                  ))}

                {overlayMode === 'pips' &&
                  pips.map((pip, index) => {
                    const sizePct = Math.max(pip.r * 2.1 * 100, 4.4);
                    return (
                      <div
                        key={pip.id}
                        className={`pip-marker ${pip.manual ? 'manual' : ''}`}
                        style={{
                          left: `${pip.x * 100}%`,
                          top: `${pip.y * 100}%`,
                          width: `${sizePct}%`,
                          aspectRatio: '1 / 1',
                        }}
                      >
                        {index + 1}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {cameraActive && !hasSnapshot && (
            <>
              <div className="scanner-reticle">
                <div className="reticle-corner tl" />
                <div className="reticle-corner tr" />
                <div className="reticle-corner bl" />
                <div className="reticle-corner br" />
              </div>
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className="btn-secondary btn-sm"
                  style={{ position: 'absolute', top: 10, right: 10 }}
                >
                  {torchOn ? t.flashOn : t.flashOff}
                </button>
              )}
            </>
          )}

          {!cameraActive && !hasSnapshot && (
            <div className="scanner-empty">
              <Camera size={22} aria-hidden="true" />
              <div style={{ fontSize: 14, fontWeight: 700 }}>
                {t.readyToScan}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: 'var(--color-muted-foreground)',
                  maxWidth: 260,
                  lineHeight: 1.4,
                }}
              >
                {cameraError ?? t.scannerHint}
              </div>
            </div>
          )}
        </div>

        {/* Capture / Upload Controls */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: cameraActive ? '1fr auto' : '1fr 1fr',
            gap: 8,
            marginTop: 10,
          }}
        >
          {cameraActive ? (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={captureFromVideo}
              >
                {t.captureAndCount}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={stopCamera}
              >
                {t.stop}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-primary" onClick={startCamera}>
                {hasSnapshot ? t.newScan : t.startCamera}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                {t.uploadPhoto}
              </button>
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
          />
        </div>

        {/* Detection Result & Overlay Mode Toggle */}
        {hasSnapshot && (
          <>
            <div className="segmented two" style={{ marginTop: 12 }}>
              <button
                type="button"
                className={`seg-btn ${overlayMode === 'ends' ? 'active' : ''}`}
                style={{ height: 32, fontSize: 12 }}
                onClick={() => setOverlayMode('ends')}
              >
                {t.overlayModeEnds} ({pairedTiles.length})
              </button>
              <button
                type="button"
                className={`seg-btn ${overlayMode === 'pips' ? 'active' : ''}`}
                style={{ height: 32, fontSize: 12 }}
                onClick={() => setOverlayMode('pips')}
              >
                {t.overlayModePips} ({pips.length})
              </button>
            </div>

            <div className="scan-result-bar">
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--color-muted-foreground)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {snapshotLabel || t.liveCaptureLabel} ·{' '}
                  {usingPairedTiles
                    ? t.pairedTilesLabel(pairedTiles.length)
                    : detection?.polarityUsed === 'light-pips'
                      ? t.lightPips
                      : t.darkPips}
                  {detection ? ` · ${detection.processingMs}ms` : ''}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginTop: 4,
                  }}
                >
                  <span className="scan-count-value tabular">
                    {totalWithBonus}
                  </span>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    {selectedBonus
                      ? t.ptsWithBonus(
                          baseCount,
                          selectedBonus.points,
                          selectedBonus.name,
                        )
                      : usingPairedTiles
                        ? 'pts'
                        : t.pipsDetected}
                  </span>
                </div>
              </div>

              {!usingPairedTiles && (
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="step-btn"
                    onClick={() => setPips((prev) => prev.slice(0, -1))}
                    disabled={pips.length === 0}
                    aria-label={t.removeOnePipAria}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="step-btn"
                    onClick={() =>
                      setPips((prev) => [
                        ...prev,
                        {
                          id: createId('manual-pip'),
                          x: 0.5,
                          y: 0.5,
                          r: 0.025,
                          confidence: 1,
                          manual: true,
                        },
                      ])
                    }
                    aria-label={t.addOnePipAria}
                  >
                    +
                  </button>
                </div>
              )}
            </div>

            {/* Compact Paired Tile Breakdown */}
            <div style={{ marginTop: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span className="section-label">
                  {t.pairedTilesLabel(pairedTiles.length)}
                </span>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={handleAddManualTile}
                >
                  {t.addTileBtn}
                </button>
              </div>

              {pairedTiles.length === 0 ? (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--color-muted-foreground)',
                    lineHeight: 1.4,
                  }}
                >
                  {t.noTilesFoundFallback}
                </div>
              ) : (
                <>
                  <div className="tile-breakdown-grid">
                    {pairedTiles.map((tile) => {
                      const isSel = tile.id === selectedTileId;
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          className={`tile-chip tabular ${isSel ? 'selected' : ''} ${tile.overrideApplied ? 'override' : ''}`}
                          onClick={() =>
                            setSelectedTileId(isSel ? null : tile.id)
                          }
                        >
                          <span>
                            {formatTileLabel(tile.endA.value, tile.endB.value)}
                          </span>
                          <span className="tile-chip-pts">
                            {tile.finalPoints}
                            {tile.overrideApplied ? '*' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      fontSize: 11.5,
                      color: 'var(--color-muted-foreground)',
                      marginTop: 6,
                    }}
                  >
                    {overlayMode === 'ends'
                      ? t.tilesBreakdownHint
                      : t.tapMarkerHint}
                  </div>
                </>
              )}
            </div>

            {/* Minimal Inline Editor for Selected Paired Tile */}
            {selectedTile && (
              <div
                className="surface-padded"
                style={{
                  marginTop: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  borderColor: 'var(--color-border-strong)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }} className="tabular">
                    {t.editTileTitle}:{' '}
                    {formatTileLabel(
                      selectedTile.endA.value,
                      selectedTile.endB.value,
                    )}{' '}
                    = {selectedTile.finalPoints} pts
                    {selectedTile.overrideApplied && (
                      <span className="tag" style={{ marginLeft: 6 }}>
                        {t.ruleOverrideTag}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="text-action-btn"
                    style={{ color: 'var(--color-destructive)' }}
                    onClick={() => handleRemoveTile(selectedTile.id)}
                  >
                    {t.remove}
                  </button>
                </div>

                <div>
                  <div className="field-label" style={{ marginBottom: 5 }}>
                    {t.endALabel}
                  </div>
                  <div className="chip-row">
                    {endValues.map((v) => (
                      <button
                        key={`sel-a-${v}`}
                        type="button"
                        className={`chip tabular ${selectedTile.endA.value === v ? 'active' : ''}`}
                        style={{ minWidth: 32, justifyContent: 'center', padding: '0 6px', minHeight: 30 }}
                        onClick={() => handleUpdateTileEnd(selectedTile.id, 'A', v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="field-label" style={{ marginBottom: 5 }}>
                    {t.endBLabel}
                  </div>
                  <div className="chip-row">
                    {endValues.map((v) => (
                      <button
                        key={`sel-b-${v}`}
                        type="button"
                        className={`chip tabular ${selectedTile.endB.value === v ? 'active' : ''}`}
                        style={{ minWidth: 32, justifyContent: 'center', padding: '0 6px', minHeight: 30 }}
                        onClick={() => handleUpdateTileEnd(selectedTile.id, 'B', v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedTile.overrideApplied && (
                  <div
                    className="tabular"
                    style={{
                      fontSize: 11.5,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    {t.standardSumLabel(selectedTile.defaultPoints)}
                  </div>
                )}
              </div>
            )}

            {shortcuts.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="section-label" style={{ marginBottom: 8 }}>
                  {t.optionalBonus}
                </div>
                <div className="chip-row">
                  {shortcuts.map((sc) => {
                    const active = selectedBonusId === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        className={`chip ${active ? 'active' : ''}`}
                        onClick={() =>
                          setSelectedBonusId(active ? null : sc.id)
                        }
                      >
                        <span>{sc.name}</span>
                        <span className="tabular">
                          {sc.points >= 0 ? `+${sc.points}` : sc.points}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                gap: 8,
                marginTop: 14,
              }}
            >
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onCommitScan(
                    totalWithBonus,
                    unitCount,
                    usingPairedTiles ? 'tiles' : 'pips',
                    selectedBonus,
                  );
                  handleClearSnapshot();
                  onClose();
                }}
              >
                {t.addScanToTeam(totalWithBonus, activeTeam.name)}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleClearSnapshot}
              >
                {t.clear}
              </button>
            </div>
          </>
        )}

        {/* Detector Settings */}
        <div className="surface-padded" style={{ marginTop: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <span className="section-label">{t.tileContrast}</span>
            {hasSnapshot && (
              <button
                type="button"
                className="text-action-btn"
                onClick={() => runDetection(polarity, sensitivity, dominoSet)}
              >
                {t.rescan}
              </button>
            )}
          </div>

          <div className="segmented" style={{ marginBottom: 14 }}>
            {(
              [
                { id: 'auto', label: t.polarityAuto },
                { id: 'dark-pips', label: t.polarityIvory },
                { id: 'light-pips', label: t.polarityDark },
              ] as { id: TilePolarity; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`seg-btn ${polarity === opt.id ? 'active' : ''}`}
                onClick={() => handlePolarityChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--color-muted-foreground)',
              marginBottom: 6,
            }}
          >
            <span>{t.detectionSensitivity}</span>
            <span
              className="tabular"
              style={{ color: 'var(--color-foreground)', fontWeight: 600 }}
            >
              {Math.round(sensitivity * 100)}%
            </span>
          </div>
          <input
            type="range"
            className="range-slider"
            min={0.1}
            max={0.95}
            step={0.05}
            value={sensitivity}
            onChange={(e) => handleSensitivityChange(Number(e.target.value))}
          />
          {detection?.backend && (
            <div
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--color-border)',
                fontSize: 11.5,
                color: 'var(--color-muted-foreground)',
              }}
            >
              {t.detectorBackendLabel}:{' '}
              <strong style={{ color: 'var(--color-foreground)' }}>
                {detection.backend === 'onnx'
                  ? 'ONNX (Rust)'
                  : detection.backend === 'rust-cv'
                    ? 'Rust CV'
                    : 'Web CV'}
              </strong>
            </div>
          )}
        </div>

        {/* Debug-only local sample photos */}
        {DEBUG_SAMPLE_IMAGES && DEBUG_SAMPLE_PHOTOS.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div className="section-label" style={{ marginBottom: 8 }}>
              {t.debugSamplesLabel}
            </div>
            <div className="chip-row">
              {DEBUG_SAMPLE_PHOTOS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="chip"
                  onClick={() => handleLoadDebugSample(sample)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
