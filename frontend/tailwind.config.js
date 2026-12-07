/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: {
        '2xl': '1440px',
      },
    },
    extend: {
      colors: {
        app: "rgb(var(--c-app) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        elevated: "rgb(var(--c-elevated) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        "line-strong": "rgb(var(--c-line-strong) / <alpha-value>)",
        brand: {
          DEFAULT: "hsl(var(--accent-h) var(--accent-s) var(--accent-l) / <alpha-value>)",
          violet: "#7b3cf0",
          blue: "#0a6cff",
        },
        blue: {
          50: "hsl(var(--accent-h) var(--accent-s) 97% / <alpha-value>)",
          100: "hsl(var(--accent-h) var(--accent-s) 94% / <alpha-value>)",
          200: "hsl(var(--accent-h) var(--accent-s) 87% / <alpha-value>)",
          300: "hsl(var(--accent-h) var(--accent-s) 77% / <alpha-value>)",
          400: "hsl(var(--accent-h) var(--accent-s) 67% / <alpha-value>)",
          500: "hsl(var(--accent-h) var(--accent-s) 60% / <alpha-value>)",
          600: "hsl(var(--accent-h) var(--accent-s) 53% / <alpha-value>)",
          700: "hsl(var(--accent-h) var(--accent-s) 45% / <alpha-value>)",
          800: "hsl(var(--accent-h) var(--accent-s) 36% / <alpha-value>)",
          900: "hsl(var(--accent-h) var(--accent-s) 28% / <alpha-value>)",
          950: "hsl(var(--accent-h) var(--accent-s) 18% / <alpha-value>)"
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          50: '#eef6ff',
          100: '#d9eaff',
          200: '#bcd9ff',
          300: '#8ec1fe',
          400: '#589efc',
          500: '#317ef6',
          600: '#1d60ea',
          700: '#154bd7',
          800: '#173eb0',
          900: '#18388b',
          950: '#132355',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        wnx: {
          blue: '#0a6cff',
          indigo: '#3b3fe6',
          cyan: '#06b6d4',
          violet: '#7b3cf0',
          navy: '#0a1633',
          emerald: '#10b981',
          amber: '#f59e0b',
          rose: '#f43f5e',
          slate: {
            850: '#151f30',
            950: '#0b0f19',
          }
        }
      },
      borderRadius: {
        none: "0px",
        sm: "6px",
        DEFAULT: "8px",
        md: "8px",
        lg: "10px",
        xl: "14px",
        "2xl": "18px",
        "3xl": "24px",
        full: "9999px",
      },
      boxShadow: {
        card: "0 1px 0 0 rgb(255 255 255 / 0.03) inset, 0 1px 2px 0 rgb(0 0 0 / 0.35), 0 8px 24px -12px rgb(0 0 0 / 0.45)",
        pop: "0 24px 64px -16px rgb(0 0 0 / 0.65), 0 0 0 1px rgb(var(--c-line-strong))",
        glow: "0 0 0 1px hsl(var(--accent-h) var(--accent-s) 60% / 0.35), 0 8px 28px -6px hsl(var(--accent-h) var(--accent-s) 55% / 0.45)",
      },
      fontFamily: {
        sans: ["Inter", "Plus Jakarta Sans", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "sans-serif"],
        // Legacy "mono" labels render in the UI font with tabular numbers;
        // real code/keys use font-code.
        mono: ["Inter", "-apple-system", "Segoe UI", "sans-serif"],
        code: ["JetBrains Mono", "Cascadia Code", "Consolas", "monospace"],
      },
      keyframes: {
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "rise-in": { from: { opacity: 0, transform: "translateY(8px)" }, to: { opacity: 1, transform: "translateY(0)" } },
        "scale-in": { from: { opacity: 0, transform: "scale(0.96)" }, to: { opacity: 1, transform: "scale(1)" } },
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'pulse-subtle': {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.6 },
        },
        'glow-pulse': {
          '0%, 100%': { boxShadow: '0 0 15px rgba(59, 130, 246, 0.4)' },
          '50%': { boxShadow: '0 0 25px rgba(59, 130, 246, 0.7)' },
        }
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out both",
        "rise-in": "rise-in 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) both",
        "scale-in": "scale-in 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) both",
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'pulse-subtle': 'pulse-subtle 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow-pulse': 'glow-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
}
