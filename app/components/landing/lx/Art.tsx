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
