import { createRoot } from 'react-dom/client';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-500.css';
import LiquidCarouselDetail from '../components/liquidCarousel/LiquidCarouselDetail';
import smr001 from '../assets/soulmetric/smr-001.jpg';
import smr002 from '../assets/soulmetric/smr-002.jpg';
import logo from '../assets/soulmetric/soulmetric.jpg';
import './demo.css';

// Infos lues sur les visuels. `text` (paragraphe) et d'autres `rows` sont possibles.
const items = [
  {
    src: smr001,
    title: 'A Taste of Soulmetric\u00a0#1',
    subtitle: 'Mauvais Parisien, Dufonk, Bisbis',
    rows: [['Référence', 'SMR 001'], ['Label', 'Soulmetric Records']],
    accent: '#f53cf0',
  },
  {
    src: smr002,
    title: 'Combining Twelve',
    subtitle: 'Bisbis',
    rows: [['Référence', 'SMR 002'], ['Label', 'Soulmetric Records']],
    accent: '#e58a7d',
  },
  {
    src: logo,
    title: 'Soulmetric Records',
    subtitle: 'Mauvais Parisien, Dufonk, Bisbis',
    rows: [['SMR 001', 'A Taste of Soulmetric #1'], ['SMR 002', 'Combining Twelve']],
  },
];
const options = { background: '#e9e5f3' };

createRoot(document.getElementById('root')).render(
  <main className="stage">
    <LiquidCarouselDetail items={items} options={options} label="Pochettes Soulmetric Records" />
    <span className="corner top left">Soulmetric</span>
    <span className="corner top right">Records</span>
    <span className="corner bottom left">SMR 001</span>
    <span className="corner bottom right">SMR 002</span>
  </main>,
);
