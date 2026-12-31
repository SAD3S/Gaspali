import type { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { parsePackageDates, type DateCandidate } from '@/domain/dateOcr';
import { recognizeText } from '@/services/textRecognition';

const PAUSE = 350;
/** Lecture nette (jour, mois et année lus) : proposée tout de suite. En dessous : il faut la relire deux fois. */
const CLEAR = 5;

/**
 * Lit la date en continu devant la caméra, sans bouton. La date trouvée n'est qu'une proposition :
 * l'écran demande toujours confirmation. `key` change à chaque produit, pour repartir à zéro.
 */
export function useDateReader(camera: RefObject<CameraView | null>, active: boolean, key: string): { candidate: DateCandidate | null; failed: boolean; clear: () => void } {
  const [candidate, setCandidate] = useState<DateCandidate | null>(null);
  const [failed, setFailed] = useState(false);
  const refused = useRef(new Set<number>());

  useEffect(() => {
    refused.current = new Set();
    setCandidate(null);
  }, [key]);

  useEffect(() => {
    if (!active || candidate) return;
    let alive = true;
    let errors = 0;
    let previous: number | null = null;
    const loop = async () => {
      while (alive) {
        try {
          const photo = await camera.current?.takePictureAsync({ quality: 0.5, shutterSound: false });
          if (photo?.uri) {
            const text = alive ? await recognizeText(photo.uri) : '';
            // Images de passage : rien n'est gardé.
            try {
              new File(photo.uri).delete();
            } catch {
              // Le système videra le cache.
            }
            const best = parsePackageDates(text).find((c) => !refused.current.has(c.date.getTime()));
            if (alive && best && (best.score >= CLEAR || previous === best.date.getTime())) {
              setCandidate(best);
              return;
            }
            previous = best?.date.getTime() ?? null;
            errors = 0;
          }
        } catch {
          // La caméra démarre, ou une image a été perdue ; au bout de plusieurs fois, on propose le calendrier.
          if (++errors >= 6 && alive) {
            setFailed(true);
            return;
          }
        }
        await new Promise((r) => setTimeout(r, PAUSE));
      }
    };
    void loop();
    return () => {
      alive = false;
    };
  }, [active, candidate, camera, key]);

  return {
    candidate,
    failed,
    clear: () => {
      if (candidate) refused.current.add(candidate.date.getTime());
      setCandidate(null);
    },
  };
}
