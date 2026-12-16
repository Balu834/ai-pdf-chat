// Hand-drawn SVG graphics for the landing page. No stock images.

export function BusDiagram() {
  return (
    <svg viewBox="0 0 320 150" width="100%" role="img" aria-label="Diagram: a bus braking while the passenger keeps moving forward" className="lx-fig">
      <defs>
        <marker id="lxArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
        </marker>
      </defs>
      {/* road */}
      <line x1="10" y1="128" x2="310" y2="128" stroke="#9CA3AF" strokeWidth="1.5" />
      {/* bus body */}
      <rect x="40" y="40" width="200" height="76" rx="10" fill="#FEF3C7" stroke="#1F2937" strokeWidth="2" />
      <rect x="216" y="52" width="20" height="30" rx="3" fill="#DBEAFE" stroke="#1F2937" strokeWidth="1.5" />
      {[56, 98, 140].map(x => <rect key={x} x={x} y="52" width="32" height="26" rx="3" fill="#DBEAFE" stroke="#1F2937" strokeWidth="1.5" />)}
      <circle cx="80" cy="118" r="12" fill="#1F2937" /><circle cx="80" cy="118" r="4" fill="#9CA3AF" />
      <circle cx="200" cy="118" r="12" fill="#1F2937" /><circle cx="200" cy="118" r="4" fill="#9CA3AF" />
      {/* passenger leaning forward */}
      <g stroke="#B45309" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <circle cx="190" cy="58" r="6" fill="#FDE68A" />
        <line x1="186" y1="64" x2="176" y2="96" />
        <line x1="176" y1="96" x2="170" y2="112" />
        <line x1="176" y1="96" x2="184" y2="112" />
        <line x1="183" y1="74" x2="200" y2="84" />
      </g>
      {/* arrows */}
      <g color="#DC2626" stroke="#DC2626" strokeWidth="2">
        <line x1="150" y1="20" x2="90" y2="20" markerEnd="url(#lxArr)" />
      </g>
      <text x="96" y="14" fontSize="10" fill="#DC2626" fontFamily="Inter, sans-serif">braking force</text>
      <g color="#2563EB" stroke="#2563EB" strokeWidth="2">
        <line x1="196" y1="40" x2="262" y2="40" markerEnd="url(#lxArr)" />
      </g>
      <text x="316" y="30" textAnchor="end" fontSize="10" fill="#2563EB" fontFamily="Inter, sans-serif">body keeps moving</text>
      <text x="14" y="146" fontSize="9.5" fill="#6B7280" fontFamily="Georgia, serif">Fig. 5.2 Inertia of motion in a braking bus</text>
    </svg>
  );
}

export function UploadArt() {
  return (
    <svg viewBox="0 0 220 130" width="100%" aria-hidden className="lx-art">
      <rect x="20" y="14" width="180" height="104" rx="14" fill="#FFF7ED" stroke="#FDBA74" strokeDasharray="6 5" strokeWidth="1.5" />
      <g transform="translate(70 26)">
        <path d="M8 0 h40 l20 20 v58 a6 6 0 0 1 -6 6 h-54 a6 6 0 0 1 -6 -6 v-72 a6 6 0 0 1 6 -6z" fill="#fff" stroke="#E5E7EB" strokeWidth="1.5" />
        <path d="M48 0 v14 a6 6 0 0 0 6 6 h14" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1.5" />
        <rect x="10" y="30" width="30" height="13" rx="3" fill="#E5484D" />
        <text x="25" y="40" fontSize="9" fontWeight="800" fill="#fff" textAnchor="middle" fontFamily="Inter, sans-serif">PDF</text>
        {[52, 60, 68].map((y, i) => <rect key={y} x="10" y={y} width={[44, 36, 40][i]} height="4" rx="2" fill="#E5E7EB" />)}
      </g>
      <rect x="44" y="100" width="132" height="6" rx="3" fill="#FED7AA" />
      <rect x="44" y="100" width="92" height="6" rx="3" fill="#F97316" />
    </svg>
  );
}

export function AskArt() {
  return (
    <svg viewBox="0 0 220 130" width="100%" aria-hidden className="lx-art">
      <rect x="62" y="16" width="140" height="40" rx="14" fill="#111827" />
      <text x="76" y="35" fontSize="11" fill="#fff" fontFamily="Inter, sans-serif">What is inertia?</text>
      <text x="76" y="49" fontSize="9" fill="#9CA3AF" fontFamily="Inter, sans-serif">Explain simply</text>
      <rect x="18" y="66" width="160" height="50" rx="14" fill="#F7F5F0" stroke="#EAE5DA" />
      {[80, 92].map((y, i) => <rect key={y} x="32" y={y} width={[128, 96][i]} height="5" rx="2.5" fill="#D6D3CC" />)}
      <rect x="32" y="102" width="62" height="10" rx="5" fill="#FEF3C7" stroke="#FCD34D" />
      <text x="63" y="110" fontSize="7.5" fontWeight="700" fill="#92400E" textAnchor="middle" fontFamily="Inter, sans-serif">Page 37</text>
    </svg>
  );
}

export function CheckArt() {
  return (
    <svg viewBox="0 0 220 130" width="100%" aria-hidden className="lx-art">
      <rect x="30" y="10" width="110" height="112" rx="8" fill="#fff" stroke="#E5E7EB" strokeWidth="1.5" />
      {[24, 34, 44].map((y, i) => <rect key={y} x="42" y={y} width={[80, 70, 76][i]} height="4" rx="2" fill="#E5E7EB" />)}
      <rect x="38" y="56" width="94" height="22" rx="4" fill="#FEF3C7" stroke="#FCD34D" />
      {[62, 70].map((y, i) => <rect key={y} x="44" y={y} width={[78, 56][i]} height="4" rx="2" fill="#D6B656" />)}
      {[88, 98, 108].map((y, i) => <rect key={y} x="42" y={y} width={[74, 82, 52][i]} height="4" rx="2" fill="#E5E7EB" />)}
      <rect x="120" y="70" width="84" height="48" rx="12" fill="#fff" stroke="#E5E7EB" />
      <circle cx="138" cy="94" r="9" fill="#DCFCE7" />
      <path d="M133.5 94.5l3 3 6-6.5" stroke="#16A34A" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <text x="152" y="91" fontSize="8.5" fontWeight="700" fill="#111827" fontFamily="Inter, sans-serif">Quiz</text>
      <text x="152" y="103" fontSize="8" fill="#6B7280" fontFamily="Inter, sans-serif">8 / 10</text>
    </svg>
  );
}

export function ClassroomArt() {
  return (
    <svg viewBox="0 0 360 220" width="100%" aria-hidden className="lx-class">
      {/* board */}
      <rect x="40" y="14" width="280" height="96" rx="8" fill="#1E3A34" stroke="#A16207" strokeWidth="5" />
      <text x="60" y="44" fontSize="14" fill="#E5E7EB" fontFamily="Georgia, serif">F = ma</text>
      <text x="60" y="68" fontSize="12" fill="#D1D5DB" fontFamily="Georgia, serif">p = mv</text>
      <text x="170" y="44" fontSize="12" fill="#D1D5DB" fontFamily="Georgia, serif">Ch 5 · Laws of Motion</text>
      <path d="M180 64 q20 -18 40 0 t40 0" stroke="#FDE68A" strokeWidth="2" fill="none" />
      <text x="60" y="94" fontSize="10" fill="#9CA3AF" fontFamily="Inter, sans-serif">Doubts? Ask Intellixy tonight</text>
      {/* desks with phones */}
      {[0, 1, 2].map(i => (
        <g key={i} transform={`translate(${48 + i * 100} 128)`}>
          <circle cx="32" cy="14" r="12" fill={["#FBBF24", "#F472B6", "#60A5FA"][i]} />
          <rect x="14" y="28" width="36" height="30" rx="10" fill={["#FDE68A", "#FBCFE8", "#BFDBFE"][i]} />
          <rect x="0" y="56" width="70" height="10" rx="3" fill="#A16207" />
          <rect x="42" y="36" width="20" height="30" rx="4" fill="#111827" />
          <rect x="44.5" y="39" width="15" height="22" rx="2" fill="#F97316" />
          <path d="M48 50l3 3 5-6" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

export function MindMapArt() {
  const nodes: [number, number, string, string][] = [
    [70, 34, "First law", "#F97316"], [250, 34, "Momentum", "#3B82F6"],
    [40, 96, "Friction", "#EAB308"], [280, 96, "Second law", "#8B5CF6"],
    [70, 158, "Third law", "#EC4899"], [250, 158, "Impulse", "#10B981"],
  ];
  return (
    <svg viewBox="0 0 340 190" width="100%" aria-hidden className="lx-art">
      {nodes.map(([x, y, , c], i) => (
        <path key={`l${i}`} d={`M170 96 Q ${(170 + x) / 2} ${(96 + y) / 2 - 10} ${x} ${y}`} stroke={c} strokeWidth="2.5" fill="none" opacity=".55" />
      ))}
      <circle cx="170" cy="96" r="34" fill="#111827" />
      <text x="170" y="92" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff" fontFamily="Inter, sans-serif">Laws of</text>
      <text x="170" y="106" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff" fontFamily="Inter, sans-serif">Motion</text>
      {nodes.map(([x, y, t, c], i) => (
        <g key={`n${i}`}>
          <rect x={x - 38} y={y - 12} width="76" height="24" rx="12" fill="#fff" stroke={c} strokeWidth="1.6" />
          <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="600" fill="#111827" fontFamily="Inter, sans-serif">{t}</text>
        </g>
      ))}
    </svg>
  );
}
