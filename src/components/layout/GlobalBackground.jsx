import React from 'react';

export default function GlobalBackground({ children }) {
  return <div className="global-layout">
    <div className="global-background" aria-hidden="true"/>
    {children}
  </div>;
}
