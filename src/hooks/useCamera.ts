import { useEffect, useState, type RefObject } from 'react';
import { STORAGE_KEYS, StorageService } from '@/services/storage';

type Status = 'idle' | 'starting' | 'on' | 'denied' | 'missing';

/** Arka kamera, video öğesinde oynatılır. Kapanınca bırakılır; ekran arkaya geçince durur, dönünce yeniden açılır. */
export function useCamera(video: RefObject<HTMLVideoElement | null>, wanted: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');

  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (!wanted || !visible) return;
    let alive = true;
    let opened: MediaStream | null = null;
    setStatus('starting');
    const ask = navigator.mediaDevices?.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    (ask ?? Promise.reject(new Error('no camera'))).then(
      (next) => {
        if (!alive) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        opened = next;
        setStream(next);
        setStatus('on');
        StorageService.set(STORAGE_KEYS.QIBLA_CAMERA, true);
      },
      (error: unknown) => {
        if (!alive) return;
        const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
        if (denied) StorageService.set(STORAGE_KEYS.QIBLA_CAMERA, false);
        setStatus(denied ? 'denied' : 'missing');
      }
    );
    return () => {
      alive = false;
      opened?.getTracks().forEach((track) => track.stop());
      setStream(null);
    };
  }, [wanted, visible]);

  useEffect(() => {
    const element = video.current;
    if (!element || !stream) return;
    element.srcObject = stream;
    void element.play().catch(() => {});
    return () => {
      element.srcObject = null;
    };
  }, [video, stream]);

  return { stream, status };
}
