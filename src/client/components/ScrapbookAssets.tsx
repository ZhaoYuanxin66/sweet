import React from 'react';
import type { PaperTheme, StickerType } from '../../shared/types.js';

export const PAPER_THEMES: Array<{ id: PaperTheme; label: string; swatch: string }> = [
  { id: 'cream', label: '奶油白', swatch: '#FFFDF8' },
  { id: 'grid', label: '方格纸', swatch: '#FAF2E6' },
  { id: 'kraft', label: '牛皮纸', swatch: '#EADBC8' },
  { id: 'lined', label: '横线笺', swatch: '#FFF9F0' },
  { id: 'dots', label: '波点纸', swatch: '#FCF2EA' }
];

export const STICKER_LIST: Array<{ id: StickerType; label: string }> = [
  { id: 'washi-yellow', label: '暖黄胶带' },
  { id: 'washi-peach', label: '蜜桃胶带' },
  { id: 'washi-sage', label: '鼠尾草胶带' },
  { id: 'heart-doodle', label: '手绘爱心' },
  { id: 'ticket-stub', label: '重逢车票' },
  { id: 'sparkle', label: '闪亮星星' },
  { id: 'coffee', label: '下午茶' },
  { id: 'plane', label: '奔赴飞机' }
];

export const StickerGraphic: React.FC<{ type: StickerType }> = ({ type }) => {
  switch (type) {
    case 'washi-yellow':
      return (
        <div
          style={{
            width: '100%',
            aspectRatio: '4.2 / 1',
            background: 'rgba(233, 184, 114, 0.72)',
            borderLeft: '3px dashed rgba(255,255,255,0.75)',
            borderRight: '3px dashed rgba(255,255,255,0.75)',
            boxShadow: '0 2px 6px rgba(61,50,44,0.08)'
          }}
        />
      );
    case 'washi-peach':
      return (
        <div
          style={{
            width: '100%',
            aspectRatio: '4.2 / 1',
            background: 'rgba(224, 122, 95, 0.58)',
            borderLeft: '3px dashed rgba(255,255,255,0.75)',
            borderRight: '3px dashed rgba(255,255,255,0.75)',
            boxShadow: '0 2px 6px rgba(61,50,44,0.08)'
          }}
        />
      );
    case 'washi-sage':
      return (
        <div
          style={{
            width: '100%',
            aspectRatio: '4.2 / 1',
            background: 'rgba(129, 178, 154, 0.65)',
            borderLeft: '3px dashed rgba(255,255,255,0.75)',
            borderRight: '3px dashed rgba(255,255,255,0.75)',
            boxShadow: '0 2px 6px rgba(61,50,44,0.08)'
          }}
        />
      );
    case 'ticket-stub':
      return (
        <svg viewBox="0 0 180 78" style={{ width: '100%', height: 'auto', display: 'block', filter: 'drop-shadow(0 3px 6px rgba(61,50,44,0.14))' }}>
          <path
            d="M8 6 H172 V28 A9 9 0 0 0 172 50 V72 H8 V50 A9 9 0 0 0 8 28 Z"
            fill="#FFF7EA"
            stroke="#C98A63"
            strokeWidth="2.5"
          />
          <line x1="126" y1="10" x2="126" y2="68" stroke="#D8B69A" strokeWidth="1.5" strokeDasharray="4 4" />
          <text x="20" y="30" fill="#9E4B2E" fontSize="12" fontWeight="700">SWEET EXPRESS</text>
          <text x="20" y="50" fill="#3D322C" fontSize="14" fontWeight="800">奔赴见你 ♥</text>
          <text x="136" y="44" fill="#C98A63" fontSize="11" fontWeight="700">520</text>
        </svg>
      );
    case 'heart-doodle':
      return (
        <svg viewBox="0 0 100 92" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <path
            d="M50 82 C20 62 8 44 8 27 C8 14 18 6 30 6 C39 6 46 11 50 18 C54 11 61 6 70 6 C82 6 92 14 92 27 C92 44 80 62 50 82 Z"
            fill="#E07A5F"
            stroke="#FFFDF9"
            strokeWidth="4"
          />
        </svg>
      );
    case 'sparkle':
      return (
        <svg viewBox="0 0 100 100" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <path
            d="M50 6 L60 40 L94 50 L60 60 L50 94 L40 60 L6 50 L40 40 Z"
            fill="#E9B872"
            stroke="#FFFDF9"
            strokeWidth="3"
          />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 100 100" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <rect x="20" y="36" width="52" height="44" rx="10" fill="#FFFDF9" stroke="#7A543E" strokeWidth="4" />
          <path d="M72 44 H80 A10 10 0 0 1 80 64 H72" fill="none" stroke="#7A543E" strokeWidth="4" />
          <path d="M34 24 Q38 14 34 8 M50 24 Q54 14 50 8" fill="none" stroke="#C98A63" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'plane':
      return (
        <svg viewBox="0 0 120 90" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <path
            d="M12 48 L106 16 L74 78 L54 54 Z"
            fill="#81B29A"
            stroke="#FFFDF9"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path d="M106 16 L54 54" stroke="#FFFDF9" strokeWidth="2.5" />
        </svg>
      );
  }
};
