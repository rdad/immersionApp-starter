import { useEffect, useRef } from 'react';
import { createGlassEffect, GLASS_DEFAULTS } from './glassEffect';

/**
 * <GlassImage src="/photo.jpg" alt="..." style={{ aspectRatio: '4 / 5' }} columns={9} />
 * Every key of GLASS_DEFAULTS can be passed as a prop.
 */
function GlassImage({ src, alt = '', className, style, ...options }) {
  const holderRef = useRef(null);
  const effectRef = useRef(null);

  useEffect(() => {
    // A disposed WebGL context can't be reused, so each mount gets its own canvas.
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    holderRef.current.append(canvas);
    const effect = createGlassEffect(canvas);
    effectRef.current = effect;
    return () => {
      effect.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    effectRef.current.setImage(src).catch(() => {
      console.error(`GlassImage: could not load ${src}`);
    });
  }, [src]);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    effectRef.current.setOptions({
      ...GLASS_DEFAULTS, ...options, ...(still && { speed: 0 }),
    });
  });

  return (
    <div
      ref={holderRef}
      role="img"
      aria-label={alt}
      className={className}
      style={{ width: '100%', aspectRatio: '4 / 5', ...style }}
    />
  );
}

export default GlassImage;
