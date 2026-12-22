import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './game.js';
import { VERSION, DATE } from './version.js';

document.getElementById('ver').textContent = `Version ${VERSION}, ${DATE}`;
const b = document.getElementById('install'); let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; b.classList.remove('hide'); });
b.onclick = async () => { ask?.prompt(); await ask?.userChoice; ask = null; b.classList.add('hide'); };
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
