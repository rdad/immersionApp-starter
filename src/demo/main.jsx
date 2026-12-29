import { createRoot } from 'react-dom/client';
import LiquidCarousel from '../components/liquidCarousel/LiquidCarousel';
import createPosters from './posters';
import './demo.css';

const posters = createPosters();

createRoot(document.getElementById('root')).render(
  <main className="stage">
    <LiquidCarousel sources={posters} label="Affiches" />
    <span className="corner top left">Tide</span>
    <span className="corner top right">Prism</span>
    <span className="corner bottom left">Ember</span>
    <span className="corner bottom right">Drift</span>
  </main>,
);
