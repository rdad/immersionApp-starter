import { createRoot } from 'react-dom/client';
import LiquidCarousel from '../components/liquidCarousel/LiquidCarousel';
import smr001 from '../assets/soulmetric/smr-001.jpg';
import smr002 from '../assets/soulmetric/smr-002.jpg';
import logo from '../assets/soulmetric/soulmetric.jpg';
import './demo.css';

const sources = [smr001, smr002, logo];
// Fond légèrement teinté : le visuel du logo est blanc, ses coins doivent se voir.
const options = { background: '#e9e5f3' };

createRoot(document.getElementById('root')).render(
  <main className="stage">
    <LiquidCarousel sources={sources} options={options} label="Pochettes Soulmetric Records" />
    <span className="corner top left">Soulmetric</span>
    <span className="corner top right">Records</span>
    <span className="corner bottom left">SMR 001</span>
    <span className="corner bottom right">SMR 002</span>
  </main>,
);
