import React from 'react';
import { Heart } from 'lucide-react';
import { StoreSettings } from '../types/store';

interface BrandMarkProps {
  settings: StoreSettings;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  showSubtitle?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  settings,
  size = 'md',
  inverted = false,
  showSubtitle = true,
}) => {
  const circleSize =
    size === 'sm' ? 'h-9 w-9 text-sm' : size === 'lg' ? 'h-13 w-13 text-xl' : 'h-10 w-10 text-base';
  const titleSize =
    size === 'sm' ? 'text-xl' : size === 'lg' ? 'text-3xl' : 'text-[22px] sm:text-2xl';

  return (
    <div className="flex items-center gap-2.5 sm:gap-3 select-none">
      {settings.logoUrl ? (
        <img
          src={settings.logoUrl}
          alt={settings.brandName}
          className={`${circleSize} rounded-full object-cover border ${
            inverted ? 'border-white/30' : 'border-[#F2B7CC]'
          } shadow-xs shrink-0`}
        />
      ) : (
        <div
          className={`${circleSize} rounded-full flex flex-col items-center justify-center font-editorial font-semibold leading-none bg-gradient-to-br from-[#F9BED3] via-[#EE8BB0] to-[#C84B78] text-white ring-1 shrink-0 ${
            inverted ? 'ring-white/30' : 'ring-white shadow-sm'
          }`}
        >
          <span className="tracking-tight">V</span>
          <Heart className="w-2.5 h-2.5 fill-white text-white -mt-0.5" />
        </div>
      )}
      <div className="leading-none">
        <div
          className={`${titleSize} font-editorial font-bold tracking-tight ${
            inverted ? 'text-white' : 'text-[#1F151A]'
          }`}
        >
          {settings.brandName}
        </div>
        {showSubtitle && (
          <div
            className={`text-[9px] sm:text-[10px] tracking-[0.14em] uppercase font-semibold mt-0.5 ${
              inverted ? 'text-[#F5C6D7]' : 'text-[#9F4E6C]'
            }`}
          >
            Joyas &amp; Detalles
          </div>
        )}
      </div>
    </div>
  );
};
