/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import React from 'react';

/**
 * Official Apple Logo SVG
 */
export function AppleLogo({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 170 170"
      fill="currentColor"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Apple logo"
    >
      <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.6-7.7-11.72-13.98-5.55-8.48-9.97-18.06-13.25-28.74-3.28-10.68-4.92-20.73-4.92-30.15 0-14.13 3.63-25.74 10.88-34.84 7.25-9.1 16.3-13.78 27.16-14.04 4.58 0 9.77 1.21 15.57 3.63 5.8 2.42 9.58 3.69 11.34 3.81 1.76.12 5.54-1.15 11.34-3.81 5.8-2.66 10.93-3.86 15.39-3.63 11.96.6 21.6 4.96 28.92 13.08-10.46 6.35-15.57 15.17-15.34 26.47.23 8.71 3.51 15.96 9.85 21.75 6.34 5.79 13.94 9.07 22.8 9.85-2.22 6.78-4.88 13.62-7.98 20.52zM119.22 31.84c0-7.39 2.68-14.29 8.04-20.71 5.36-6.42 12.04-10.45 20.03-12.1-.03 1.13-.1 2.29-.21 3.49-.67 7.02-3.46 13.73-8.37 20.13-4.91 6.4-11.45 10.37-19.63 11.91-.3-1.07-.46-2.07-.46-3z" />
    </svg>
  );
}

/**
 * Official Microsoft Windows 11 / Windows 4-Square Logo SVG
 */
export function WindowsLogo({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="currentColor"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Windows logo"
    >
      <path d="M0 0h41.4v41.4H0zM46.6 0H88v41.4H46.6zM0 46.6h41.4V88H0zM46.6 46.6H88V88H46.6z" />
    </svg>
  );
}
