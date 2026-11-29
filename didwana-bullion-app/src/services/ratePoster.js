import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { APP_INFO } from '../config/constants';
import dbLogoHdr from '../assets/db-logo-hdr.png';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fmtINR(val) {
  const n = Math.round(Number(val || 0));
  return n > 0 ? `₹${n.toLocaleString('en-IN')}` : '--';
}

/**
 * Generates an executive #090909 Obsidian & 24K Gold branded daily rate poster PNG.
 */
export async function generateRatePosterDataUrl(rates, siteConfig) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Deep obsidian background + subtle gold studio glow
  ctx.fillStyle = '#090909';
  ctx.fillRect(0, 0, W, H);
  const rad = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 320, 620);
  rad.addColorStop(0, 'rgba(212, 175, 55, 0.20)');
  rad.addColorStop(1, 'rgba(9, 9, 9, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // Outer fine gold frame
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // Brand logo at top
  try {
    const logo = await loadImage(dbLogoHdr);
    ctx.drawImage(logo, (W - 190) / 2, 58, 190, 190);
  } catch {
    // Continue gracefully without image if unavailable
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E5C158';
  ctx.font = 'bold 42px serif';
  ctx.fillText('DIDWANA BULLION', W / 2, 290);

  ctx.fillStyle = '#B8A88A';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('NEW MONIKA JEWELLERS  •  DAILY LIVE RATE BULLETIN', W / 2, 328);

  const stamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 21px monospace';
  ctx.fillText(stamp, W / 2, 370);

  const rows = [
    {
      label: 'Jodhpur Gold 995 Ready (3% GST / 10g)',
      sub: 'Live Regional Bullion Ask',
      val: fmtINR(rates?.HB?.items?.gold995?.ask || rates?.HB?.items?.gold995?.bid),
      accent: '#E5C158',
    },
    {
      label: 'Sujangarh Gold 99.50 RTGS (3% GST / 10g)',
      sub: 'Bank RTGS Settlement Rate',
      val: fmtINR(rates?.MOSUN?.items?.gold995_rtgs?.ask || rates?.MOSUN?.items?.gold995?.ask),
      accent: '#34D399',
    },
    {
      label: 'Gold 22K (916) BIS HUID (10g)',
      sub: 'Showroom Jewellery Standard',
      val: fmtINR(rates?.HB?.items?.gold916?.ask || rates?.MOSUN?.items?.gold916?.ask),
      accent: '#F5E6A3',
    },
    {
      label: 'Silver Bank Peti 999 (1 KG / 3% GST)',
      sub: 'Ready Fine Silver Bar',
      val: fmtINR(rates?.HB?.items?.silverPeti?.ask || rates?.MOSUN?.items?.silverPeti_rtgs?.ask),
      accent: '#E5E7EB',
    },
    {
      label: 'Silver Chorsa 98.00 (1 KG)',
      sub: 'Regional Silver Benchmark',
      val: fmtINR(rates?.HB?.items?.silverChorsa?.ask || rates?.MOSUN?.items?.silverChorsa?.ask),
      accent: '#D1D5DB',
    },
    {
      label: 'IBJA Official Gold 999 (3% GST / 10g)',
      sub: 'National Benchmark Index',
      val: fmtINR(rates?.IBJA?.items?.gold24k?.ask || rates?.IBJA?.items?.gold995?.ask),
      accent: '#93C5FD',
    },
  ];

  let y = 425;
  for (const r of rows) {
    ctx.fillStyle = '#15100B';
    ctx.strokeStyle = '#3D2E1A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(70, y, W - 140, 114, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F5F0E6';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(r.label, 100, y + 48);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '500 19px sans-serif';
    ctx.fillText(r.sub, 100, y + 84);

    ctx.textAlign = 'right';
    ctx.fillStyle = r.accent;
    ctx.font = 'bold 38px monospace';
    ctx.fillText(r.val, W - 100, y + 70);

    y += 134;
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    `Booking Desk: ${siteConfig?.contactPhone || APP_INFO.contactPhone}`,
    W / 2,
    H - 100
  );
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 20px sans-serif';
  ctx.fillText(siteConfig?.showroomAddress || APP_INFO.address, W / 2, H - 64);

  return canvas.toDataURL('image/png');
}

export async function shareRatePoster(rates, siteConfig) {
  const dataUrl = await generateRatePosterDataUrl(rates, siteConfig);
  const base64 = dataUrl.split(',')[1];
  const fileName = `didwana-bullion-rates-${Date.now()}.png`;
  const textSummary = `Didwana Bullion Live Rates — Jodhpur 995: ${fmtINR(rates?.HB?.items?.gold995?.ask)} | Sujangarh RTGS: ${fmtINR(rates?.MOSUN?.items?.gold995_rtgs?.ask)} | Silver Peti: ${fmtINR(rates?.HB?.items?.silverPeti?.ask)}`;

  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'Didwana Bullion Daily Rates',
      text: textSummary,
      files: [saved.uri],
      dialogTitle: 'Share Daily Rate Poster',
    });
    return dataUrl;
  }

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ title: 'Didwana Bullion Daily Rates', text: textSummary, files: [file] });
    return dataUrl;
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  a.click();
  return dataUrl;
}
