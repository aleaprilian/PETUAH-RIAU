import React from "react";

export function PetuahMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="petuah-swirl-1" x1="6" y1="8" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1F2A6B" />
          <stop offset="52%" stopColor="#154B96" />
          <stop offset="100%" stopColor="#1A96D6" />
        </linearGradient>
        <linearGradient id="petuah-swirl-2" x1="56" y1="10" x2="12" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A96D6" />
          <stop offset="60%" stopColor="#4DA9E0" />
          <stop offset="100%" stopColor="#154B96" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#petuah-swirl-1)" />
      <path
        d="M15 26C19 15 33 10 44 16C34 15 24 21 22 31C20 40 26 48 35 50C21 51 11 39 15 26Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M49 38C45 49 31 54 20 48C30 49 40 43 42 33C44 24 38 16 29 14C43 13 53 25 49 38Z"
        fill="url(#petuah-swirl-2)"
      />
      <circle cx="32" cy="32" r="8" fill="#FFFFFF" />
      <circle cx="32" cy="32" r="4.2" fill="#1F2A6B" />
    </svg>
  );
}

export function PetuahLogo({
  showTagline = true,
  inverted = false,
  markSize = 40,
}: {
  showTagline?: boolean;
  inverted?: boolean;
  markSize?: number;
}) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <PetuahMark size={markSize} />
      <div className="min-w-0 leading-none">
        <div className="text-[20px] font-extrabold tracking-tight">
          <span className={inverted ? "text-white" : "text-petuah-navy"}>PET</span>
          <span className={inverted ? "text-[#7FD1FA]" : "text-petuah-cyan"}>UAH</span>
        </div>
        {showTagline && (
          <div
            className={`text-[9.5px] font-semibold tracking-[0.1px] mt-1 truncate ${
              inverted ? "text-white/75" : "text-petuah-muted"
            }`}
          >
            Peta Statistik &amp; Ulasan Daerah
          </div>
        )}
      </div>
    </div>
  );
}
