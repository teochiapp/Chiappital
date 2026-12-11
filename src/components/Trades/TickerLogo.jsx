// components/Trades/TickerLogo.jsx - Logo animado de empresa con contraste adaptativo y monograma gradiente
import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { motion } from 'framer-motion';
import companyLogoService from '../../services/companyLogoService';

const MONOGRAM_PALETTES = [
  ['#0ea5e9', '#6366f1'], // Sky -> Indigo
  ['#10b981', '#06b6d4'], // Emerald -> Cyan
  ['#8b5cf6', '#ec4899'], // Violet -> Pink
  ['#f59e0b', '#ef4444'], // Amber -> Red
  ['#3b82f6', '#2dd4bf'], // Blue -> Teal
  ['#f97316', '#eab308'], // Orange -> Yellow
  ['#14b8a6', '#6366f1'], // Teal -> Indigo
  ['#a855f7', '#3b82f6'], // Purple -> Blue
];

// Cache de contraste detectado por URL: 'dark' (fondo oscuro) | 'light' (fondo claro)
const backdropCache = new Map();

function detectOptimalBackdrop(url) {
  if (!url) return Promise.resolve('dark');
  if (backdropCache.has(url)) return Promise.resolve(backdropCache.get(url));

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (mode) => {
      backdropCache.set(url, mode);
      resolve(mode);
    };

    img.onload = () => {
      try {
        const sampleSize = 24;
        const canvas = document.createElement('canvas');
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return done('dark');

        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

        let visibleCount = 0;
        let lumaSum = 0;
        let darkPixels = 0;
        let brightPixels = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 40) continue; // ignorar píxeles transparentes
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          visibleCount++;
          lumaSum += luma;
          if (luma < 65) darkPixels++;
          if (luma > 195) brightPixels++;
        }

        if (visibleCount === 0) return done('dark');

        const avgLuma = lumaSum / visibleCount;
        const darkRatio = darkPixels / visibleCount;
        const brightRatio = brightPixels / visibleCount;

        // Solo usar fondo claro si el logo es claramente oscuro (ej. ícono negro sobre transparente)
        if (avgLuma < 85 && darkRatio > 0.55 && brightRatio < 0.2) {
          return done('light');
        }
        // Logos blancos (HIMS, IREN, etc.) y logos coloridos se ven nítidos sobre fondo oscuro
        return done('dark');
      } catch {
        return done('dark');
      }
    };

    img.onerror = () => done('dark');
    img.src = url;
  });
}

export function getTickerPalette(symbol = '') {
  const clean = String(symbol || '').trim().toUpperCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_PALETTES[hash % MONOGRAM_PALETTES.length];
}

export function useTickerLogo(symbol) {
  const clean = String(symbol || '').trim().toUpperCase();
  const [logoUrl, setLogoUrl] = useState(() => {
    const cached = companyLogoService.getCachedLogo(clean);
    return cached === undefined ? null : cached;
  });

  useEffect(() => {
    if (!clean) {
      setLogoUrl(null);
      return;
    }
    const cached = companyLogoService.getCachedLogo(clean);
    if (cached !== undefined) {
      setLogoUrl(cached);
      return;
    }
    let active = true;
    companyLogoService.getCompanyLogo(clean).then((url) => {
      if (active) setLogoUrl(url);
    });
    return () => {
      active = false;
    };
  }, [clean]);

  return logoUrl;
}

const LogoFrame = styled(motion.div)`
  position: relative;
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: ${(p) => Math.round(p.$size * 0.27)}px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: ${(p) => {
    if (!p.$hasImage) return `linear-gradient(135deg, ${p.$c1} 0%, ${p.$c2} 100%)`;
    if (p.$backdrop === 'light') return 'linear-gradient(145deg, #f8fafc 0%, #e2e8f0 100%)';
    return 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)';
  }};
  padding: ${(p) => (p.$hasImage ? `${Math.max(5, Math.round(p.$size * 0.14))}px` : '0px')};
  border: 1px solid
    ${(p) => {
      if (!p.$hasImage) return 'rgba(255, 255, 255, 0.2)';
      if (p.$backdrop === 'light') return 'rgba(255, 255, 255, 0.35)';
      return 'rgba(148, 163, 184, 0.24)';
    }};
  box-shadow: ${(p) =>
    p.$glow
      ? `0 6px 18px -4px ${p.$c1}55, inset 0 1px 0 rgba(255, 255, 255, 0.16)`
      : '0 4px 12px rgba(0, 0, 0, 0.28)'};
  transition: background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
`;

const LogoImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 5px;
  display: block;
`;

const MonogramText = styled.span`
  font-family: 'Unbounded', sans-serif;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: #ffffff;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  font-size: ${(p) => p.$fontSize}px;
  line-height: 1;
  user-select: none;
`;

const TickerLogo = ({
  symbol = '',
  logoUrl: explicitUrl,
  size = 48,
  glow = true,
  interactive = true,
  className,
}) => {
  const autoUrl = useTickerLogo(explicitUrl === undefined ? symbol : '');
  const resolvedUrl = explicitUrl !== undefined ? explicitUrl : autoUrl;
  const [imgFailed, setImgFailed] = useState(false);
  const [backdrop, setBackdrop] = useState(() =>
    resolvedUrl && backdropCache.has(resolvedUrl) ? backdropCache.get(resolvedUrl) : 'dark'
  );

  useEffect(() => {
    setImgFailed(false);
    if (!resolvedUrl) return;
    if (backdropCache.has(resolvedUrl)) {
      setBackdrop(backdropCache.get(resolvedUrl));
      return;
    }
    let active = true;
    detectOptimalBackdrop(resolvedUrl).then((mode) => {
      if (active) setBackdrop(mode);
    });
    return () => {
      active = false;
    };
  }, [resolvedUrl, symbol]);

  const clean = String(symbol || '').trim().toUpperCase();
  const baseTicker = clean.split('.')[0].replace(/[^A-Z0-9]/g, '');
  const initials = baseTicker.slice(0, baseTicker.length <= 3 ? baseTicker.length : 3) || '?';
  const [c1, c2] = getTickerPalette(clean);
  const showImage = Boolean(resolvedUrl) && !imgFailed;
  const fontSize = Math.max(10, Math.round(size * (initials.length >= 3 ? 0.27 : 0.34)));

  return (
    <LogoFrame
      className={className}
      $size={size}
      $hasImage={showImage}
      $backdrop={backdrop}
      $c1={c1}
      $c2={c2}
      $glow={glow}
      whileHover={interactive ? { scale: 1.09, rotate: -3 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
    >
      {showImage ? (
        <LogoImg
          src={resolvedUrl}
          alt={`${clean} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <MonogramText $fontSize={fontSize}>{initials}</MonogramText>
      )}
    </LogoFrame>
  );
};

export default TickerLogo;
