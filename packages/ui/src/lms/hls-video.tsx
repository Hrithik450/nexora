import Hls from 'hls.js';
import { useEffect, useRef, type VideoHTMLAttributes } from 'react';

export interface HlsVideoProps extends VideoHTMLAttributes<HTMLVideoElement> {
  src: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}

function extractToken(url: string): string | null {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    return parsed.searchParams.get('token');
  } catch {
    return null;
  }
}

function stripToken(url: string): string {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    parsed.searchParams.delete('token');
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}

export function HlsVideo({ src, videoRef: externalRef, ...rest }: HlsVideoProps) {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const elRef = externalRef ?? internalRef;
  const tokenRef = useRef<string | null>(extractToken(src));
  const baseSrc = stripToken(src);

  useEffect(() => {
    const nextToken = extractToken(src);
    if (nextToken) {
      tokenRef.current = nextToken;
    }
  }, [src]);

  useEffect(() => {
    const video = elRef.current;
    if (!video || !src) return;

    const isHls = baseSrc.includes('.m3u8');

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        xhrSetup: (xhr, url) => {
          const freshToken = tokenRef.current;
          if (!freshToken) return;
          try {
            const parsed = new URL(url, window.location.origin);
            parsed.searchParams.set('token', freshToken);
            xhr.open('GET', parsed.toString(), true);
          } catch {
            // Keep original URL if parsing fails
          }
        },
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          hls.destroy();
        }
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      return () => {
        hls.destroy();
      };
    }

    video.src = src;
    return () => {
      video.removeAttribute('src');
      video.load();
    };
    // Only re-initialize the player when the underlying media path changes, not when the token rotates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseSrc, elRef]);

  return <video ref={elRef} {...rest} />;
}
