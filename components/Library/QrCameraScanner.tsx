'use client';

import React, { useState, useRef, useEffect, useCallback, useSyncExternalStore } from 'react';
import { Camera, CameraOff, Image as ImageIcon, AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { isDeviceSyncToken } from '@/lib/device-sync';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return typeof ctor === 'function' ? ctor : null;
}

const emptySubscribe = () => () => {};
const getClientSupported = () => Boolean(getBarcodeDetectorCtor());
const getServerSupported = () => false;

interface QrCameraScannerProps {
  onTokenDetected: (token: string) => void;
}

export const QrCameraScanner: React.FC<QrCameraScannerProps> = ({ onTokenDetected }) => {
  const { t } = useLanguage();
  const isDetectorSupported = useSyncExternalStore(
    emptySubscribe,
    getClientSupported,
    getServerSupported
  );

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const sessionIdRef = useRef(0);
  const isStartingRef = useRef(false);
  const onTokenDetectedRef = useRef(onTokenDetected);

  useEffect(() => {
    onTokenDetectedRef.current = onTokenDetected;
  }, [onTokenDetected]);

  const stopCamera = useCallback(() => {
    sessionIdRef.current += 1;
    isStartingRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (isMountedRef.current) {
      setIsCameraActive(false);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  // Attach active MediaStream once the <video> element is mounted in the DOM
  useEffect(() => {
    if (!isCameraActive) return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    const DetectorCtor = getBarcodeDetectorCtor();
    if (!videoEl || !stream || !DetectorCtor) return;

    const activeSession = sessionIdRef.current;
    const detector = new DetectorCtor({ formats: ['qr_code'] });
    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {});

    let lastScanTs = 0;
    const scanLoop = async (ts: number) => {
      if (
        !isMountedRef.current ||
        sessionIdRef.current !== activeSession ||
        !streamRef.current ||
        !videoRef.current
      ) {
        return;
      }
      if (ts - lastScanTs >= 250 && videoRef.current.readyState >= 2) {
        lastScanTs = ts;
        try {
          const results = await detector.detect(videoRef.current);
          if (!isMountedRef.current || sessionIdRef.current !== activeSession) return;
          for (const item of results) {
            const raw = item.rawValue?.trim() || '';
            if (isDeviceSyncToken(raw)) {
              stopCamera();
              onTokenDetectedRef.current(raw);
              return;
            }
          }
        } catch {
          // Ignore transient frame decode errors
        }
      }
      if (isMountedRef.current && sessionIdRef.current === activeSession && streamRef.current) {
        rafRef.current = requestAnimationFrame(scanLoop);
      }
    };

    rafRef.current = requestAnimationFrame(scanLoop);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isCameraActive, stopCamera]);

  const startCamera = async () => {
    if (isStartingRef.current || streamRef.current) return;
    setScanError(null);
    const DetectorCtor = getBarcodeDetectorCtor();
    if (!DetectorCtor) {
      setScanError(t('sync.cameraUnsupported'));
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setScanError(t('sync.cameraDenied'));
      return;
    }

    isStartingRef.current = true;
    const currentSession = ++sessionIdRef.current;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });

      // If unmounted or cancelled while awaiting camera permission, release hardware immediately
      if (!isMountedRef.current || sessionIdRef.current !== currentSession) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      isStartingRef.current = false;
      streamRef.current = stream;
      setIsCameraActive(true);
    } catch {
      isStartingRef.current = false;
      if (isMountedRef.current && sessionIdRef.current === currentSession) {
        stopCamera();
        setScanError(t('sync.cameraDenied'));
      }
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError(null);

    const DetectorCtor = getBarcodeDetectorCtor();
    if (!DetectorCtor) {
      setScanError(t('sync.cameraUnsupported'));
      return;
    }

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const results = await detector.detect(bitmap);
      const matched = results.find((r) => isDeviceSyncToken(r.rawValue?.trim() || ''));
      if (matched?.rawValue) {
        stopCamera();
        onTokenDetected(matched.rawValue.trim());
      } else {
        setScanError(t('sync.qrNotFoundInImage'));
      }
    } catch {
      setScanError(t('sync.qrNotFoundInImage'));
    } finally {
      bitmap?.close();
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {isCameraActive ? (
          <button
            type="button"
            id="device-sync-stop-camera-btn"
            onClick={stopCamera}
            className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CameraOff className="w-3.5 h-3.5" />
            <span>{t('sync.stopCamera')}</span>
          </button>
        ) : (
          <button
            type="button"
            id="device-sync-scan-camera-btn"
            onClick={startCamera}
            className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 accent-text" />
            <span>{t('sync.scanCamera')}</span>
          </button>
        )}

        {isDetectorSupported && (
          <label className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
            <span>{t('sync.scanImage')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleScanImageFile}
              className="hidden"
            />
          </label>
        )}
      </div>

      {isCameraActive && (
        <div className="relative rounded-2xl overflow-hidden bg-black border border-[var(--accent)]/60 aspect-video">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-40 h-40 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
          </div>
          <p className="absolute bottom-2 inset-x-3 text-center text-[11px] font-medium text-white drop-shadow">
            {t('sync.cameraHint')}
          </p>
        </div>
      )}

      {scanError && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{scanError}</span>
        </div>
      )}
    </div>
  );
};
