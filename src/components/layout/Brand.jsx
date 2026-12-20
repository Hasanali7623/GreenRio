import React from 'react';

export function BrandMark({ size = 42 }) {
  return <img className="green-rio-mark" src="/green-rio-mark.svg" width={size} height={size}
    alt="" aria-hidden="true"/>;
}

export function Brand({ compact = false, onDark = false }) {
  return <div className={'brand-lockup' + (onDark ? ' brand-on-dark' : '')} aria-label="Green Rio">
    <BrandMark/>
    {!compact && <div className="brand-text"><strong>GREEN RIO</strong><span>Restaurant • Banquet • Rooms</span></div>}
  </div>;
}

export function BrandFooter() {
  return <>© 2026 Green Rio <span>|</span> Designed &amp; Developed by <strong>Halitech</strong></>;
}
