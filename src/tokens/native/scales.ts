// =============================================================
// このファイルは scripts/generate-platform-tokens.mjs により自動生成されています。
// 直接編集しないでください。tokens.json / src/themes/*.css を変更し、
// `npm run generate:tokens` を実行してください。
// source: tokens.json v2.1.0 (sha256:b67d7a575b20)
// =============================================================

export const scales = {
  "spacing": {
    "unit": 4,
    "scale": [
      0,
      4,
      8,
      12,
      16,
      20,
      24,
      28,
      32,
      36,
      40,
      44,
      48,
      52,
      56,
      60
    ],
    "section": {
      "xs": 32,
      "sm": 40,
      "md": 48,
      "lg": 56,
      "xl": 64,
      "2xl": 80
    }
  },
  "breakpoints": {
    "viewport": {
      "sm": {
        "value": 640,
        "role": "switch",
        "tailwindPrefix": "sm:",
        "meaning": "狭幅モバイルから横並び可能な幅への最初の切替",
        "implementation": "Tailwind CSS v4 default @media (width >= 40rem)"
      },
      "md": {
        "value": 768,
        "role": "switch",
        "tailwindPrefix": "md:",
        "meaning": "タブレット・中幅画面でのレイアウト切替",
        "implementation": "Tailwind CSS v4 default @media (width >= 48rem)"
      },
      "lg": {
        "value": 1024,
        "role": "switch",
        "tailwindPrefix": "lg:",
        "meaning": "デスクトップナビ・サイドバーを表示する主要切替",
        "implementation": "Tailwind CSS v4 default @media (width >= 64rem)"
      },
      "xl": {
        "value": 1280,
        "role": "content-max",
        "tailwindPrefix": "max-w-7xl / xl:",
        "meaning": "wide Container のコンテンツ幅上限",
        "implementation": "Tailwind CSS v4 default 80rem",
        "rule": "上限段では新しいレイアウト変形を追加せず、Container の最大幅制御に使う"
      }
    },
    "container": {
      "sm": {
        "value": 384,
        "tailwindPrefix": "@sm:",
        "implementation": "Tailwind CSS v4 default 24rem"
      },
      "md": {
        "value": 448,
        "tailwindPrefix": "@md:",
        "implementation": "Tailwind CSS v4 default 28rem"
      },
      "xl": {
        "value": 576,
        "tailwindPrefix": "@xl:",
        "implementation": "Tailwind CSS v4 default 36rem"
      },
      "2xl": {
        "value": 672,
        "tailwindPrefix": "@2xl:",
        "implementation": "Tailwind CSS v4 default 42rem"
      },
      "3xl": {
        "value": 768,
        "tailwindPrefix": "@3xl:",
        "implementation": "Tailwind CSS v4 default 48rem"
      },
      "4xl": {
        "value": 896,
        "tailwindPrefix": "@4xl:",
        "implementation": "Tailwind CSS v4 default 56rem"
      }
    }
  },
  "borderRadius": {
    "none": 0,
    "sm": 6,
    "md": 10,
    "lg": 14,
    "xl": 18,
    "2xl": 22,
    "full": 9999
  },
  "typography": {
    "heading": {
      "3xl": {
        "fontSize": 28,
        "fontWeight": "700",
        "lineHeight": 42,
        "letterSpacing": 1.12
      },
      "2xl": {
        "fontSize": 24,
        "fontWeight": "700",
        "lineHeight": 36,
        "letterSpacing": 0.96
      },
      "xl": {
        "fontSize": 21,
        "fontWeight": "700",
        "lineHeight": 32,
        "letterSpacing": 0.84
      },
      "lg": {
        "fontSize": 18,
        "fontWeight": "700",
        "lineHeight": 27,
        "letterSpacing": 0.72
      },
      "md": {
        "fontSize": 16,
        "fontWeight": "700",
        "lineHeight": 24,
        "letterSpacing": 0.64
      },
      "sm": {
        "fontSize": 14,
        "fontWeight": "700",
        "lineHeight": 21,
        "letterSpacing": 0.56
      }
    },
    "body": {
      "lg": {
        "fontSize": 18,
        "fontWeight": "400",
        "lineHeight": 32
      },
      "md": {
        "fontSize": 16,
        "fontWeight": "400",
        "lineHeight": 28
      },
      "sm": {
        "fontSize": 14,
        "fontWeight": "400",
        "lineHeight": 21
      },
      "xs": {
        "fontSize": 12,
        "fontWeight": "400",
        "lineHeight": 18
      }
    },
    "label": {
      "lg": {
        "fontSize": 16,
        "fontWeight": "700",
        "lineHeight": 24,
        "letterSpacing": 0.64
      },
      "md": {
        "fontSize": 14,
        "fontWeight": "700",
        "lineHeight": 21,
        "letterSpacing": 0.56
      },
      "sm": {
        "fontSize": 12,
        "fontWeight": "500",
        "lineHeight": 18
      },
      "xs": {
        "fontSize": 10,
        "fontWeight": "500",
        "lineHeight": 15
      }
    },
    "display": {
      "xl": {
        "fontSize": 48,
        "fontWeight": "700",
        "lineHeight": 60,
        "letterSpacing": -0.96
      },
      "lg": {
        "fontSize": 36,
        "fontWeight": "700",
        "lineHeight": 47,
        "letterSpacing": -0.36
      }
    },
    "caption": {
      "fontSize": 11,
      "fontWeight": "400",
      "lineHeight": 17
    },
    "caption-strong": {
      "fontSize": 11,
      "fontWeight": "600",
      "lineHeight": 16
    },
    "prose-meta": {
      "fontSize": 13,
      "fontWeight": "600",
      "lineHeight": 18
    }
  },
  "shadows": {
    "sm": {
      "boxShadow": "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
      "elevation": 1
    },
    "md": {
      "boxShadow": "0 0 8px rgba(20, 20, 20, 0.08)",
      "elevation": 3
    },
    "lg": {
      "boxShadow": "0px 12px 32px -4px rgba(24, 24, 27, 0.12), 0px 8px 16px -6px rgba(24, 24, 27, 0.12)",
      "elevation": 8
    },
    "dialog": {
      "boxShadow": "0px 12px 32px -4px rgba(24, 24, 27, 0.12), 0px 8px 16px -6px rgba(24, 24, 27, 0.12), 0px 1px 4px 1px rgba(0, 0, 0, 0.2)",
      "elevation": 12
    },
    "tooltip": {
      "boxShadow": "0px 8px 8px -4px rgba(24, 24, 27, 0.08), 0px 4px 6px -4px rgba(24, 24, 27, 0.12)",
      "elevation": 6
    },
    "sticky-inline-start": {
      "boxShadow": "8px 0 12px -3px rgba(0, 0, 0, 0.3)",
      "elevation": 2
    },
    "sticky-inline-end": {
      "boxShadow": "-8px 0 12px -3px rgba(0, 0, 0, 0.3)",
      "elevation": 2
    }
  },
  "touchTargets": {
    "buttonCTA": {
      "min": 44,
      "recommended": 48
    },
    "iconButton": {
      "min": 44,
      "recommended": 48
    },
    "textInput": {
      "min": 44,
      "recommended": 48
    },
    "chip": {
      "min": 32,
      "recommended": 36,
      "hitSlop": "視覚 32〜36px ＋ 透明拡張で実効 44px を確保する"
    },
    "navItem": {
      "min": 44,
      "recommended": 48
    }
  },
  "motion": {
    "duration": {
      "fast": 150,
      "base": 200,
      "slow": 300,
      "slower": 500,
      "sheetEnter": 320,
      "sheetSettle": 280,
      "ring": 400,
      "press": 100,
      "crossfade": 150
    },
    "easing": {
      "standard": [
        0,
        0,
        0.58,
        1
      ],
      "emphasized": [
        0.32,
        0.72,
        0,
        1
      ],
      "accelerate": [
        0.42,
        0,
        1,
        1
      ],
      "decelerate": [
        0.16,
        1,
        0.3,
        1
      ],
      "bounce": [
        0.34,
        1.56,
        0.64,
        1
      ],
      "press": [
        0.25,
        1,
        0.5,
        1
      ]
    },
    "pressScale": {
      "strong": 0.94,
      "medium": 0.97,
      "weak": 0.98
    },
    "spring": {
      "standard": {
        "dampingRatio": 1,
        "response": 0.35,
        "stiffness": 322.2728,
        "damping": 35.9039,
        "mass": 1
      },
      "momentum": {
        "dampingRatio": 0.8,
        "response": 0.3,
        "stiffness": 438.6491,
        "damping": 33.5103,
        "mass": 1
      }
    }
  },
  "zIndex": {
    "base": 0,
    "raised": 10,
    "sticky": 30,
    "nav": 40,
    "floating": 45,
    "overlay": 50,
    "modal": 60,
    "alertOverlay": 900,
    "alert": 910,
    "coachmarkOverlay": 950,
    "coachmark": 960,
    "popover": 1000,
    "toast": 1100,
    "tooltip": 1200,
    "skipLink": 1300
  },
  "elevation": {
    "flat": {
      "offset": 0,
      "bottomBorderWidth": 0
    },
    "raised": {
      "offset": 4,
      "bottomBorderWidth": 4
    }
  },
  "categorical": {
    "1": {
      "hue": "red",
      "base": "#EF4444",
      "subtle": "#FEE2E2",
      "bold": "#B91C1C"
    },
    "2": {
      "hue": "sky",
      "base": "#0EA5E9",
      "subtle": "#E0F2FE",
      "bold": "#0369A1"
    },
    "3": {
      "hue": "teal",
      "base": "#14B8A6",
      "subtle": "#CCFBF1",
      "bold": "#0F766E"
    },
    "4": {
      "hue": "slate",
      "base": "#64748B",
      "subtle": "#F1F5F9",
      "bold": "#334155"
    },
    "5": {
      "hue": "yellow",
      "base": "#EAB308",
      "subtle": "#FEF9C3",
      "bold": "#A16207"
    },
    "6": {
      "hue": "indigo",
      "base": "#6366F1",
      "subtle": "#E0E7FF",
      "bold": "#4338CA"
    },
    "7": {
      "hue": "orange",
      "base": "#F97316",
      "subtle": "#FFEDD5",
      "bold": "#C2410C"
    },
    "8": {
      "hue": "cyan",
      "base": "#06B6D4",
      "subtle": "#CFFAFE",
      "bold": "#0E7490"
    },
    "9": {
      "hue": "pink",
      "base": "#EC4899",
      "subtle": "#FCE7F3",
      "bold": "#BE185D"
    },
    "10": {
      "hue": "rose",
      "base": "#F43F5E",
      "subtle": "#FFE4E6",
      "bold": "#BE123C"
    },
    "11": {
      "hue": "blue",
      "base": "#3B82F6",
      "subtle": "#DBEAFE",
      "bold": "#1D4ED8"
    },
    "12": {
      "hue": "lime",
      "base": "#84CC16",
      "subtle": "#ECFCCB",
      "bold": "#4D7C0F"
    },
    "13": {
      "hue": "amber",
      "base": "#F59E0B",
      "subtle": "#FEF3C7",
      "bold": "#B45309"
    },
    "14": {
      "hue": "fuchsia",
      "base": "#D946EF",
      "subtle": "#FAE8FF",
      "bold": "#A21CAF"
    },
    "15": {
      "hue": "purple",
      "base": "#A855F7",
      "subtle": "#F3E8FF",
      "bold": "#7E22CE"
    },
    "16": {
      "hue": "violet",
      "base": "#8B5CF6",
      "subtle": "#EDE9FE",
      "bold": "#6D28D9"
    }
  },
  "brandExternal": {
    "line": "#06C755",
    "googleBorder": "#DADCE0",
    "apple": "#000000",
    "amazon": "#232F3E"
  }
} as const;
