import { useEffect, useRef } from 'react';
import LiquidCarouselScene from './LiquidCarouselScene';
import './LiquidCarousel.css';

/**
 * Remplit son parent. `sources` (URL ou canvas) et `options` doivent être
 * stables d'un rendu à l'autre : les changer recrée la scène.
 */
function LiquidCarousel({ sources, options, label = 'Carrousel' }) {
  const container = useRef(null);

  useEffect(() => {
    const scene = new LiquidCarouselScene(container.current, sources, options);
    return () => scene.dispose();
  }, [sources, options]);

  return (
    <div
      ref={container}
      className="liquid-carousel"
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
    />
  );
}

export default LiquidCarousel;
