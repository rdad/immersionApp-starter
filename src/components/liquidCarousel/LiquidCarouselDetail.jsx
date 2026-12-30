import { useEffect, useRef, useState } from 'react';
import LiquidCarouselDetailScene from './LiquidCarouselDetailScene';
import './LiquidCarousel.css';
import './LiquidCarouselDetail.css';

/**
 * Carrousel dont chaque pochette s'ouvre au clic. `items` et `options` doivent
 * être stables d'un rendu à l'autre (voir LiquidCarouselDetailScene).
 */
function LiquidCarouselDetail({ items, options, label = 'Carrousel' }) {
  const container = useRef(null);
  const closeButton = useRef(null);
  const scene = useRef(null);
  const [item, setItem] = useState(null);

  useEffect(() => {
    const instance = new LiquidCarouselDetailScene(container.current, items, options, setItem);
    scene.current = instance;
    return () => instance.dispose();
  }, [items, options]);

  useEffect(() => {
    if (item) closeButton.current.focus({ preventScroll: true });
  }, [item]);

  const close = () => {
    container.current.focus({ preventScroll: true });
    scene.current.close();
  };

  return (
    <div
      className="liquid-detail"
      onKeyDown={(event) => event.key === 'Escape' && item && close()}
    >
      <div
        ref={container}
        className="liquid-carousel"
        role="group"
        aria-roledescription="carousel"
        aria-label={`${label}. Flèches pour défiler, Entrée pour ouvrir.`}
        tabIndex={0}
      />
      {/* Les infos sont dessinées dans le canvas : même contenu pour les lecteurs d'écran. */}
      <div className="liquid-detail-text" aria-live="polite">
        {item && (
          <>
            <h2>{item.title}</h2>
            {item.subtitle && <p>{item.subtitle}</p>}
            {item.text && <p>{item.text}</p>}
            {item.tracks && (
              <ol>
                {item.tracks.map(({ title, artist, duration }) => (
                  <li key={title}>{[title, artist, duration].filter(Boolean).join(', ')}</li>
                ))}
              </ol>
            )}
            <dl>
              {item.rows?.map(([name, value]) => (
                <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          </>
        )}
      </div>
      <button
        ref={closeButton}
        type="button"
        className={`liquid-detail-close${item ? ' is-visible' : ''}`}
        onClick={close}
      >
        Fermer
      </button>
    </div>
  );
}

export default LiquidCarouselDetail;
