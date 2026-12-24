// Do not edit: improve the material in the Library (a new version, made current) and run the tool. The API is sdk/src/shading/library.js.
export const ROLES = {
 "ground:cobbles": {
  "id": "cobbles",
  "name": "Cobbles",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "cobbles",
     "base": {
      "color": "#8a8378",
      "roughness": 0.8241
     },
     "bump": {
      "strength": 1.117
     },
     "filter": true,
     "layers": [
      {
       "name": "stone-tint",
       "noise": {
        "type": "voronoi",
        "scale": 13.87,
        "jitter": 0.5367,
        "seed": "cb"
       },
       "target": "color",
       "ramp": [
        [
         0,
         "#ffedd8"
        ],
        [
         0.35,
         "#e8eff4"
        ],
        [
         0.7,
         "#ffffff"
        ],
        [
         1,
         "#ffffea"
        ]
       ]
      },
      {
       "name": "mortar",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": 13.87,
        "jitter": 0.5367,
        "seed": "cb"
       },
       "remap": [
        {
         "threshold": 0.1368,
         "soft": 0.07
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "mortar-colour",
       "from": "mortar",
       "target": "color",
       "color": "#1c2110",
       "amount": 0.95
      },
      {
       "name": "mortar-bump",
       "from": "mortar",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.0116
      },
      {
       "name": "dome",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 13.87,
        "jitter": 0.5367,
        "seed": "cb"
       },
       "remap": [
        {
         "levels": [
          0,
          0.75
         ]
        },
        {
         "invert": true
        }
       ],
       "target": "bump",
       "depth": 0.07
      },
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 8.534,
        "octaves": 4,
        "seed": "cb-m"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c7b8a9"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "mottle-bump",
       "from": "mottle",
       "target": "bump",
       "depth": 0.002582
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 52.93,
        "octaves": 3,
        "seed": "cb-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cfc9bf"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "moss-zones",
       "noise": {
        "type": "fbm",
        "scale": 3,
        "octaves": 3,
        "seed": "cb-mz"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.1
       },
       "mask": "mortar"
      },
      {
       "name": "moss",
       "from": "moss-zones",
       "target": "color",
       "color": "#5d6e3a",
       "amount": 0.4386
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 1.394,
        "octaves": 3,
        "seed": "cb-d"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#9a9082"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      }
     ]
    }
   }
  ]
 },
 "concrete": {
  "id": "concrete",
  "name": "Concrete",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "concrete",
     "base": {
      "color": "#e1e2df",
      "roughness": 0.9348
     },
     "bump": {
      "strength": 0.8512
     },
     "filter": true,
     "layers": [
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 0.5216,
        "octaves": 4,
        "seed": "cc-m"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c5cdce"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "panels",
       "noise": {
        "type": "bands",
        "axis": [
         0,
         1,
         0
        ],
        "scale": 0.524,
        "wobble": 0.02,
        "seed": "cc-p"
       },
       "remap": {
        "threshold": 0.015,
        "soft": 0.01
       }
      },
      {
       "name": "panel-colour",
       "from": "panels",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#595c5d"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "panel-bump",
       "from": "panels",
       "target": "bump",
       "depth": 0.0005
      },
      {
       "name": "pit-zones",
       "noise": {
        "type": "fbm",
        "scale": 2.5,
        "octaves": 3,
        "seed": "cc-pz"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.15
       }
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 68.65,
        "jitter": 1,
        "seed": "cc-pits"
       },
       "remap": [
        {
         "threshold": 0.09,
         "soft": 0.03
        },
        {
         "invert": true
        }
       ],
       "mask": "pit-zones"
      },
      {
       "name": "pit-colour",
       "from": "pits",
       "target": "color",
       "blend": "multiply",
       "color": "#4d4b47",
       "amount": 0.7485
      },
      {
       "name": "pit-bump",
       "from": "pits",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.002348
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 51.87,
        "octaves": 3,
        "seed": "cc-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#87777e"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.002102
      },
      {
       "name": "stains",
       "noise": {
        "type": "fbm",
        "scale": [
         1.6,
         0.3,
         1.6
        ],
        "octaves": 4,
        "seed": "cc-s"
       },
       "remap": {
        "levels": [
         0.5,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "color": "#6f6d67",
       "amount": 0.2189
      },
      {
       "name": "crack-zones",
       "noise": {
        "type": "fbm",
        "scale": 0.9,
        "octaves": 2,
        "seed": "cc-cz"
       },
       "remap": {
        "threshold": 0.58,
        "soft": 0.1
       }
      },
      {
       "name": "cracks",
       "noise": {
        "type": "ridged",
        "scale": 2,
        "octaves": 3,
        "seed": "cc-cr"
       },
       "remap": [
        {
         "levels": [
          0.4,
          1
         ]
        },
        {
         "threshold": 0.7953,
         "soft": 0.02
        }
       ],
       "mask": "crack-zones"
      },
      {
       "name": "crack-colour",
       "from": "cracks",
       "target": "color",
       "blend": "multiply",
       "color": "#3f3d3a",
       "amount": 0.35
      }
     ]
    }
   }
  ]
 },
 "metal:copper": {
  "id": "copper-verdigris",
  "name": "Copper to verdigris",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-15",
    "label": "Procedural: written for architecture",
    "render": "thumb.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "copper-verdigris",
     "space": "world",
     "base": {
      "color": "#9c6a4c",
      "roughness": 0.46,
      "metalness": 0.45
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "tarnish",
       "noise": {
        "type": "fbm",
        "scale": 0.55,
        "octaves": 4,
        "seed": "cu-t"
       },
       "remap": {
        "levels": [
         0.25,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#5a3b2d"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "sheet",
       "noise": {
        "type": "fbm",
        "scale": 7,
        "octaves": 3,
        "seed": "cu-s"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d2c3b8"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "runs",
       "noise": {
        "type": "fbm",
        "scale": 1.8,
        "octaves": 4,
        "seed": "cu-r",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.07
        }
       },
       "remap": {
        "levels": [
         0.3,
         0.8
        ]
       }
      },
      {
       "name": "cover",
       "noise": {
        "type": "fbm",
        "scale": 0.75,
        "octaves": 5,
        "seed": "cu-p",
        "warp": {
         "amount": 0.45,
         "scale": 0.6
        }
       },
       "remap": {
        "levels": [
         0.15,
         0.85
        ]
       }
      },
      {
       "name": "cover-runs",
       "from": "runs",
       "into": "cover",
       "blend": "add",
       "amount": 0.4
      },
      {
       "name": "patina",
       "from": "cover",
       "remap": [
        {
         "add": "@patina"
        },
        {
         "threshold": 1.02,
         "soft": 0.16
        }
       ]
      },
      {
       "name": "verdigris",
       "from": "patina",
       "target": "color",
       "color": "#5e9e88",
       "amount": 1
      },
      {
       "name": "verd-tone",
       "noise": {
        "type": "fbm",
        "scale": 2.6,
        "octaves": 3,
        "seed": "cu-v"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#a9bdb2"
        ],
        [
         1,
         "#ffffff"
        ]
       ],
       "mask": "patina"
      },
      {
       "name": "streaks",
       "from": "runs",
       "remap": {
        "threshold": 0.62,
        "soft": 0.14
       },
       "target": "color",
       "color": "#3d7262",
       "amount": 0.5,
       "mask": "@patina"
      },
      {
       "name": "bare-metal",
       "from": "patina",
       "target": "metalness",
       "value": 0
      },
      {
       "name": "crust-rough",
       "from": "patina",
       "target": "roughness",
       "value": 0.86
      },
      {
       "name": "crust",
       "from": "patina",
       "target": "bump",
       "depth": 0.0006
      },
      {
       "name": "pits",
       "noise": {
        "type": "fbm",
        "scale": 26,
        "octaves": 2,
        "seed": "cu-k"
       },
       "remap": {
        "levels": [
         0.3,
         0.9
        ]
       },
       "target": "bump",
       "depth": 0.00015
      }
     ]
    }
   }
  ]
 },
 "roof:coppi": {
  "id": "coppi-roof",
  "name": "Coppi",
  "category": "material",
  "current": 2,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-19",
    "label": "Procedural: written for architecture",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "coppi-roof",
     "space": "world",
     "base": {
      "color": "#a8643f",
      "roughness": 0.86
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "firing",
       "noise": {
        "type": "fbm",
        "scale": 0.6,
        "octaves": 3,
        "seed": "cp-f"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d6c0b2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "clay",
       "noise": {
        "type": "fbm",
        "scale": 24,
        "octaves": 3,
        "seed": "cp-c"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#dccbbf"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "clay-bump",
       "from": "clay",
       "target": "bump",
       "depth": 0.0003
      },
      {
       "name": "specks",
       "noise": {
        "type": "fbm",
        "scale": 3.5,
        "octaves": 4,
        "seed": "cp-s"
       },
       "remap": {
        "threshold": 0.7,
        "soft": 0.06
       }
      },
      {
       "name": "specks-colour",
       "from": "specks",
       "target": "color",
       "color": "#9a968a",
       "amount": 0.35
      },
      {
       "name": "specks-bump",
       "from": "specks",
       "target": "bump",
       "depth": 0.0005
      },
      {
       "name": "specks-rough",
       "from": "specks",
       "target": "roughness",
       "value": 0.95
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 1.2,
        "octaves": 3,
        "seed": "cp-d"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#b9aca2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-19",
    "label": "Procedural: new look",
    "render": "thumb.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "coppi-roof",
     "space": "world",
     "base": {
      "color": "#a8643f",
      "roughness": 0.92
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "firing",
       "noise": {
        "type": "fbm",
        "scale": 0.6,
        "octaves": 3,
        "seed": "cp-f"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d6c0b2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "clay",
       "noise": {
        "type": "fbm",
        "scale": 24,
        "octaves": 3,
        "seed": "cp-c"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#dccbbf"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "clay-bump",
       "from": "clay",
       "target": "bump",
       "depth": 0.0003
      },
      {
       "name": "specks",
       "noise": {
        "type": "fbm",
        "scale": 3.5,
        "octaves": 4,
        "seed": "cp-s"
       },
       "remap": {
        "threshold": 0.7,
        "soft": 0.06
       }
      },
      {
       "name": "specks-colour",
       "from": "specks",
       "target": "color",
       "color": "#9a968a",
       "amount": 0.35
      },
      {
       "name": "specks-bump",
       "from": "specks",
       "target": "bump",
       "depth": 0.0005
      },
      {
       "name": "specks-rough",
       "from": "specks",
       "target": "roughness",
       "value": 0.95
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 1.2,
        "octaves": 3,
        "seed": "cp-d"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#b9aca2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      }
     ]
    }
   }
  ]
 },
 "roof:kawara": {
  "id": "kawara-roof",
  "name": "Kawara",
  "category": "material",
  "current": 2,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-18",
    "label": "Procedural: written for architecture",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "kawara-roof",
     "space": "world",
     "base": {
      "color": "#5e5f62",
      "roughness": 0.46,
      "metalness": 0.12
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "smoke",
       "noise": {
        "type": "fbm",
        "scale": 0.45,
        "octaves": 3,
        "seed": "kw-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d0d1d3"
        ],
        [
         0.6,
         "#ffffff"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "silver",
       "noise": {
        "type": "fbm",
        "scale": 1.6,
        "octaves": 3,
        "seed": "kw-s"
       },
       "remap": {
        "levels": [
         0.35,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#e8e9ec"
        ]
       ]
      },
      {
       "name": "skin",
       "noise": {
        "type": "fbm",
        "scale": 9,
        "octaves": 3,
        "seed": "kw-k"
       },
       "remap": {
        "levels": [
         0.25,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d8d9dc"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "skin-bump",
       "from": "skin",
       "target": "bump",
       "depth": 0.00025
      },
      {
       "name": "worn",
       "noise": {
        "type": "fbm",
        "scale": 4.5,
        "octaves": 4,
        "seed": "kw-w"
       },
       "remap": {
        "threshold": 0.8,
        "soft": 0.05
       }
      },
      {
       "name": "worn-clay",
       "from": "worn",
       "target": "color",
       "color": "#7d6a5a",
       "amount": 0.35
      },
      {
       "name": "worn-rough",
       "from": "worn",
       "target": "roughness",
       "value": 0.85
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 2.6,
        "octaves": 4,
        "seed": "kw-l"
       },
       "remap": {
        "threshold": 0.82,
        "soft": 0.05
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#9c9c86",
       "amount": 0.45
      },
      {
       "name": "lichen-rough",
       "from": "lichen",
       "target": "roughness",
       "value": 0.95
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-19",
    "label": "Procedural: new look",
    "render": "versions/v2.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "kawara-roof",
     "space": "world",
     "base": {
      "color": "#5e5f62",
      "roughness": 0.62,
      "metalness": 0.06
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "smoke",
       "noise": {
        "type": "fbm",
        "scale": 0.45,
        "octaves": 3,
        "seed": "kw-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d0d1d3"
        ],
        [
         0.6,
         "#ffffff"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "silver",
       "noise": {
        "type": "fbm",
        "scale": 1.6,
        "octaves": 3,
        "seed": "kw-s"
       },
       "remap": {
        "levels": [
         0.35,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#e8e9ec"
        ]
       ]
      },
      {
       "name": "skin",
       "noise": {
        "type": "fbm",
        "scale": 9,
        "octaves": 3,
        "seed": "kw-k"
       },
       "remap": {
        "levels": [
         0.25,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d8d9dc"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "skin-bump",
       "from": "skin",
       "target": "bump",
       "depth": 0.00025
      },
      {
       "name": "worn",
       "noise": {
        "type": "fbm",
        "scale": 4.5,
        "octaves": 4,
        "seed": "kw-w"
       },
       "remap": {
        "threshold": 0.8,
        "soft": 0.05
       }
      },
      {
       "name": "worn-clay",
       "from": "worn",
       "target": "color",
       "color": "#7d6a5a",
       "amount": 0.35
      },
      {
       "name": "worn-rough",
       "from": "worn",
       "target": "roughness",
       "value": 0.85
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 2.6,
        "octaves": 4,
        "seed": "kw-l"
       },
       "remap": {
        "threshold": 0.82,
        "soft": 0.05
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#9c9c86",
       "amount": 0.45
      },
      {
       "name": "lichen-rough",
       "from": "lichen",
       "target": "roughness",
       "value": 0.95
      }
     ]
    }
   }
  ]
 },
 "ground:moss": {
  "id": "moss-ground",
  "name": "Moss ground",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-11",
    "label": "The kit's moss ground",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "moss-ground",
     "bump": {
      "strength": "@bumpK"
     },
     "layers": [
      {
       "name": "mounds",
       "noise": {
        "type": "fbm",
        "scale": [
         1.9,
         1.9,
         1.9
        ],
        "octaves": 2,
        "lacunarity": 3.3,
        "gain": 0.64,
        "seed": "mounds"
       }
      },
      {
       "name": "detail",
       "noise": {
        "type": "fbm",
        "scale": 21,
        "octaves": 2,
        "lacunarity": 2.85,
        "gain": 0.55,
        "seed": "detail"
       },
       "remap": {
        "mul": 1,
        "add": -0.5
       },
       "into": "mounds",
       "blend": "add",
       "amount": 0.42,
       "mask": "@fine"
      },
      {
       "name": "tone",
       "from": "mounds",
       "remap": {
        "levels": [
         0.3,
         0.72
        ]
       },
       "target": "color",
       "ramp": [
        [
         0.1,
         "@cDark"
        ],
        [
         0.5,
         "@cMid"
        ],
        [
         0.95,
         "@cLight"
        ]
       ]
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 0.9,
        "octaves": 3,
        "seed": "lichen"
       },
       "remap": {
        "threshold": 0.56,
        "soft": 0.1
       },
       "mask": {
        "layer": "mounds",
        "threshold": 0.6,
        "soft": 0.12
       },
       "target": "color",
       "color": "@cLichen",
       "amount": 0.45
      },
      {
       "name": "olive",
       "noise": {
        "type": "fbm",
        "scale": 0.45,
        "octaves": 3,
        "seed": "olive"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.14
       },
       "target": "color",
       "color": "@cOlive",
       "amount": 0.5
      },
      {
       "name": "patches",
       "noise": {
        "type": "fbm",
        "scale": "@gs",
        "octaves": 2,
        "lacunarity": 3.1,
        "seed": "patches"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "@pLo"
        ],
        [
         1,
         "@pHi"
        ]
       ]
      },
      {
       "name": "hollows",
       "from": "mounds",
       "remap": {
        "levels": [
         0.28,
         0.5
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#6f6f6f"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "relief",
       "from": "mounds",
       "target": "bump",
       "depth": 0.32
      },
      {
       "name": "micro",
       "noise": {
        "type": "fbm",
        "scale": 70,
        "octaves": 2,
        "seed": "micro"
       },
       "target": "bump",
       "depth": 0.0035,
       "mask": "@fine"
      }
     ]
    }
   }
  ]
 },
 "bark:oak": {
  "id": "oak-bark",
  "name": "Oak bark",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-11",
    "label": "The kit's bark",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every tree is an instance: its own values inside these ranges, picked from its seed (hue and value are a plus-or-minus share, lichen, age and wet a range), through uniforms only.",
     "hue": 0.08,
     "value": 0.15,
     "roughness": 0.08,
     "lichen": [
      0,
      0.4
     ],
     "age": [
      0,
      1
     ],
     "wet": [
      0,
      0.25
     ]
    },
    "stack": {
     "name": "bark",
     "bump": {
      "strength": 1
     },
     "layers": [
      {
       "name": "furrows",
       "noise": {
        "type": "ridged",
        "scale": "@ridgeFreq",
        "stretch": {
         "axis": "@T",
         "k": "@stretch"
        },
        "octaves": 4,
        "lacunarity": 2.3,
        "gain": 0.32
       },
       "remap": [
        {
         "invert": true
        },
        {
         "levels": [
          0,
          0.7,
          0.85
         ]
        }
       ]
      },
      {
       "name": "furrow-bump",
       "from": "furrows",
       "target": "bump",
       "depth": "@depth"
      },
      {
       "name": "furrow-colour",
       "from": "furrows",
       "target": "color",
       "ramp": [
        [
         0.2,
         "@cB"
        ],
        [
         0.6,
         "@cA"
        ]
       ]
      },
      {
       "name": "grooves",
       "from": "furrows",
       "remap": {
        "levels": [
         0.05,
         0.38
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#262626"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "cracks",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": "@crackFreq",
        "stretch": {
         "axis": "@T",
         "k": "@crackStretch"
        },
        "jitter": 0.9
       },
       "remap": [
        {
         "threshold": 0.09,
         "soft": 0.06
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "crack-colour",
       "from": "cracks",
       "target": "color",
       "color": "#1e1813",
       "amount": "@crack"
      },
      {
       "name": "crack-bump",
       "from": "cracks",
       "target": "bump",
       "blend": "subtract",
       "depth": "@depth",
       "amount": "@crack"
      },
      {
       "name": "patches",
       "noise": {
        "type": "fbm",
        "scale": "@pscale",
        "octaves": 3,
        "seed": "patches"
       },
       "remap": {
        "threshold": 0.52,
        "soft": 0.05
       },
       "target": "color",
       "ramp": [
        [
         0,
         "@cA"
        ],
        [
         1,
         "@cB"
        ]
       ],
       "amount": "@patch"
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 3,
        "octaves": 5,
        "gain": 0.6,
        "seed": "lichen"
       },
       "remap": {
        "threshold": 0.6,
        "soft": 0.012
       },
       "mask": {
        "layer": "furrows",
        "levels": [
         0.3,
         0.8
        ]
       },
       "amount": "@lichen"
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#a2a888",
       "amount": 0.85
      },
      {
       "name": "lichen-tone",
       "noise": {
        "type": "perlin",
        "scale": 9,
        "seed": "lichen-tone"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.12
       },
       "mask": "lichen",
       "target": "color",
       "color": "#c4b46a",
       "amount": 0.35
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.0012
      },
      {
       "name": "lichen-matte",
       "from": "lichen",
       "target": "roughness",
       "value": 0.97
      },
      {
       "name": "grit",
       "noise": {
        "type": "fbm",
        "scale": 38,
        "octaves": 2,
        "seed": "grit"
       },
       "target": "bump",
       "depth": 0.0009
      },
      {
       "name": "damp",
       "noise": {
        "type": "fbm",
        "scale": 3,
        "stretch": {
         "axis": "@T",
         "k": 0.25
        },
        "octaves": 3,
        "seed": "damp"
       },
       "remap": {
        "levels": [
         0.3,
         0.62
        ]
       }
      },
      {
       "name": "wet-dark",
       "from": "damp",
       "target": "color",
       "blend": "multiply",
       "color": "#8c8c8c",
       "mask": "@attr.wet"
      },
      {
       "name": "wet-gloss",
       "from": "damp",
       "target": "roughness",
       "value": 0.5,
       "mask": "@attr.wet"
      }
     ]
    }
   }
  ]
 },
 "paint:weathered": {
  "id": "paint-weathered",
  "name": "Weathered paint on steel",
  "category": "material",
  "current": 1,
  "merged": [
   "rust-heavy"
  ],
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Harvested from the tanker",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.02,
     "value": 0.05,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "paint-weathered",
     "space": "object",
     "filter": true,
     "base": {
      "color": "#ffffff",
      "roughness": 0.6,
      "metalness": 0.15
     },
     "bump": {
      "strength": 1
     },
     "layers": [
      {
       "name": "tone",
       "noise": {
        "type": "fbm",
        "scale": 0.07,
        "octaves": 3,
        "seed": "tone"
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.2,
         "#e2dfd9"
        ],
        [
         0.8,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "blotch",
       "noise": {
        "type": "fbm",
        "scale": 0.6,
        "octaves": 3,
        "seed": "blotch"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#efece6"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "rust",
       "noise": {
        "type": "fbm",
        "scale": 0.61,
        "octaves": 5,
        "lacunarity": 2.7,
        "gain": 0.52,
        "seed": "rust"
       },
       "remap": {
        "threshold": 0.66,
        "soft": 0.07
       }
      },
      {
       "name": "rust-colour",
       "from": "rust",
       "target": "color",
       "color": "#6b3519",
       "amount": 0.92
      },
      {
       "name": "rust-core",
       "noise": {
        "type": "fbm",
        "scale": 14,
        "octaves": 2,
        "seed": "rust-core"
       },
       "remap": {
        "levels": [
         0.35,
         0.72
        ]
       },
       "mask": "rust",
       "target": "color",
       "color": "#3a1f12",
       "amount": 0.7
      },
      {
       "name": "rust-rough",
       "from": "rust",
       "target": "roughness",
       "value": 0.93
      },
      {
       "name": "rust-metal",
       "from": "rust",
       "target": "metalness",
       "value": 0.04
      },
      {
       "name": "rust-bump",
       "from": "rust",
       "target": "bump",
       "depth": 0.0012
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 38,
        "jitter": 0.9,
        "seed": "pits"
       },
       "remap": [
        {
         "threshold": 0.2,
         "soft": 0.06
        },
        {
         "invert": true
        }
       ],
       "mask": "rust",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.0008
      },
      {
       "name": "streaks",
       "noise": {
        "type": "fbm",
        "scale": [
         5,
         0.32,
         5
        ],
        "octaves": 3,
        "seed": "streaks"
       },
       "remap": {
        "threshold": 0.62,
        "soft": 0.1
       },
       "mask": {
        "input": "@up",
        "levels": [
         0.05,
         0.75
        ],
        "invert": true
       }
      },
      {
       "name": "streak-colour",
       "from": "streaks",
       "target": "color",
       "color": "#7a4424",
       "amount": 0.42
      },
      {
       "name": "salt",
       "noise": {
        "type": "fbm",
        "scale": 0.09,
        "octaves": 4,
        "gain": 0.6,
        "seed": "salt"
       },
       "remap": {
        "threshold": 0.58,
        "soft": 0.2
       },
       "mask": {
        "input": "@up",
        "levels": [
         0.2,
         0.9
        ]
       }
      },
      {
       "name": "salt-colour",
       "from": "salt",
       "target": "color",
       "color": "#cfcac1",
       "amount": 0.32
      },
      {
       "name": "salt-rough",
       "from": "salt",
       "target": "roughness",
       "value": 0.8,
       "amount": 0.5
      },
      {
       "name": "grime",
       "input": "@up",
       "remap": {
        "levels": [
         -0.95,
         -0.15
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#6d6a64"
        ],
        [
         1,
         "#ffffff"
        ]
       ],
       "amount": 0.6
      }
     ]
    }
   }
  ]
 },
 "stone:granite": {
  "id": "rock-granite",
  "name": "Granite",
  "category": "material",
  "current": 2,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-11",
    "label": "Noises only",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "rock-granite",
     "base": {
      "color": "@bedColour",
      "roughness": 0.8
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 0.45,
        "octaves": 3,
        "seed": "mottle"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cbc6c0"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "joints",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         0.5,
         0.1,
         0.5
        ],
        "jitter": 0.9,
        "seed": "joints"
       },
       "remap": [
        {
         "threshold": 0.012,
         "soft": 0.006
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "joint-colour",
       "from": "joints",
       "target": "color",
       "blend": "multiply",
       "color": "#1c1a19",
       "amount": 0.95
      },
      {
       "name": "joint-bump",
       "from": "joints",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.04
      },
      {
       "name": "hair-zones",
       "noise": {
        "type": "fbm",
        "scale": 0.7,
        "octaves": 2,
        "seed": "hair-zones"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.08
       }
      },
      {
       "name": "hairlines",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         1.1,
         0.35,
         1.1
        ],
        "jitter": 1,
        "seed": "hair"
       },
       "remap": [
        {
         "threshold": 0.008,
         "soft": 0.004
        },
        {
         "invert": true
        }
       ],
       "mask": "hair-zones"
      },
      {
       "name": "hair-colour",
       "from": "hairlines",
       "target": "color",
       "blend": "multiply",
       "color": "#3a3634",
       "amount": 0.7
      },
      {
       "name": "hair-bump",
       "from": "hairlines",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.006
      },
      {
       "name": "feldspar",
       "noise": {
        "type": "voronoi",
        "scale": 22,
        "seed": "feldspar"
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.5,
         "#ffffff"
        ],
        [
         0.52,
         "#f0d6cf"
        ]
       ]
      },
      {
       "name": "mica",
       "noise": {
        "type": "voronoi",
        "scale": 38,
        "seed": "mica"
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.15,
         "#1e1d1c"
        ],
        [
         0.17,
         "#cfcfcf"
        ],
        [
         0.4,
         "#cfcfcf"
        ],
        [
         0.42,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 60,
        "octaves": 3,
        "seed": "grain"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#dcd9d5"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.001
      },
      {
       "name": "streaks",
       "noise": {
        "type": "fbm",
        "scale": [
         2.4,
         0.22,
         2.4
        ],
        "octaves": 4,
        "seed": "streaks"
       },
       "remap": {
        "levels": [
         0.45,
         0.8
        ]
       },
       "mask": [
        {
         "input": "@up",
         "threshold": 0.5,
         "soft": 0.2,
         "invert": true
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#6b6258",
       "amount": 0.2
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 2.6,
        "octaves": 4,
        "gain": 0.55,
        "seed": "lichen"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.06
       },
       "mask": [
        {
         "input": "@crevice",
         "invert": true
        },
        {
         "input": "@up",
         "levels": [
          -0.5,
          0.5
         ]
        }
       ]
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#b8c084",
       "amount": 0.75
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.001
      },
      {
       "name": "lichen-matte",
       "from": "lichen",
       "target": "roughness",
       "value": 0.95
      },
      {
       "name": "orange-zones",
       "noise": {
        "type": "fbm",
        "scale": 1.2,
        "octaves": 2,
        "seed": "orange-zones"
       },
       "remap": {
        "threshold": 0.45,
        "soft": 0.06
       }
      },
      {
       "name": "orange",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 4.5,
        "seed": "orange"
       },
       "remap": [
        {
         "threshold": 0.12,
         "soft": 0.03
        },
        {
         "invert": true
        }
       ],
       "mask": [
        "orange-zones",
        {
         "input": "@crevice",
         "invert": true
        }
       ],
       "target": "color",
       "color": "#d4781f",
       "amount": 0.9
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 2.5,
        "octaves": 3,
        "seed": "dirt"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "mask": [
        {
         "input": "@crevice",
         "levels": [
          0.15,
          0.8
         ]
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#4a4038",
       "amount": 0.85
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.3,
        "octaves": 4,
        "seed": "moss"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.08
       },
       "mask": [
        {
         "input": "@mossWhere",
         "levels": [
          0.45,
          0.9
         ]
        }
       ]
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "ramp": [
        [
         0,
         "@mossA"
        ],
        [
         1,
         "@mossB"
        ]
       ],
       "mask": "moss"
      },
      {
       "name": "moss-bump",
       "from": "moss",
       "target": "bump",
       "depth": 0.008
      },
      {
       "name": "moss-matte",
       "from": "moss",
       "target": "roughness",
       "value": 0.98
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-11",
    "label": "Cached",
    "render": "versions/v2.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "rock-granite",
     "base": {
      "color": "@bedColour",
      "roughness": 0.8
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "tile": {
      "size": 1.4,
      "depth": 0.003,
      "chroma": 0.5
     },
     "layers": [
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 0.45,
        "octaves": 3,
        "seed": "mottle"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cbc6c0"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "joints",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         0.5,
         0.1,
         0.5
        ],
        "jitter": 0.9,
        "seed": "joints"
       },
       "remap": [
        {
         "threshold": 0.012,
         "soft": 0.006
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "joint-colour",
       "from": "joints",
       "target": "color",
       "blend": "multiply",
       "color": "#1c1a19",
       "amount": 0.95
      },
      {
       "name": "joint-bump",
       "from": "joints",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.04
      },
      {
       "name": "hair-zones",
       "noise": {
        "type": "fbm",
        "scale": 0.7,
        "octaves": 2,
        "seed": "hair-zones"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.08
       }
      },
      {
       "name": "hairlines",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         1.1,
         0.35,
         1.1
        ],
        "jitter": 1,
        "seed": "hair"
       },
       "remap": [
        {
         "threshold": 0.008,
         "soft": 0.004
        },
        {
         "invert": true
        }
       ],
       "mask": "hair-zones"
      },
      {
       "name": "hair-colour",
       "from": "hairlines",
       "target": "color",
       "blend": "multiply",
       "color": "#3a3634",
       "amount": 0.7
      },
      {
       "name": "hair-bump",
       "from": "hairlines",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.006
      },
      {
       "name": "feldspar",
       "noise": {
        "type": "voronoi",
        "scale": 22,
        "seed": "feldspar"
       },
       "cache": true,
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.5,
         "#ffffff"
        ],
        [
         0.52,
         "#f0d6cf"
        ]
       ]
      },
      {
       "name": "mica",
       "noise": {
        "type": "voronoi",
        "scale": 38,
        "seed": "mica"
       },
       "cache": true,
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.15,
         "#1e1d1c"
        ],
        [
         0.17,
         "#cfcfcf"
        ],
        [
         0.4,
         "#cfcfcf"
        ],
        [
         0.42,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 60,
        "octaves": 3,
        "seed": "grain"
       },
       "cache": true,
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#dcd9d5"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "cache": true,
       "target": "bump",
       "depth": 0.001
      },
      {
       "name": "streaks",
       "noise": {
        "type": "fbm",
        "scale": [
         2.4,
         0.22,
         2.4
        ],
        "octaves": 4,
        "seed": "streaks"
       },
       "remap": {
        "levels": [
         0.45,
         0.8
        ]
       },
       "mask": [
        {
         "input": "@up",
         "threshold": 0.5,
         "soft": 0.2,
         "invert": true
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#6b6258",
       "amount": 0.2
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 2.6,
        "octaves": 4,
        "gain": 0.55,
        "seed": "lichen"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.06
       },
       "mask": [
        {
         "input": "@crevice",
         "invert": true
        },
        {
         "input": "@up",
         "levels": [
          -0.5,
          0.5
         ]
        }
       ]
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#b8c084",
       "amount": 0.75
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.001
      },
      {
       "name": "lichen-matte",
       "from": "lichen",
       "target": "roughness",
       "value": 0.95
      },
      {
       "name": "orange-zones",
       "noise": {
        "type": "fbm",
        "scale": 1.2,
        "octaves": 2,
        "seed": "orange-zones"
       },
       "remap": {
        "threshold": 0.45,
        "soft": 0.06
       }
      },
      {
       "name": "orange",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 4.5,
        "seed": "orange"
       },
       "remap": [
        {
         "threshold": 0.12,
         "soft": 0.03
        },
        {
         "invert": true
        }
       ],
       "mask": [
        "orange-zones",
        {
         "input": "@crevice",
         "invert": true
        }
       ],
       "target": "color",
       "color": "#d4781f",
       "amount": 0.9
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 2.5,
        "octaves": 3,
        "seed": "dirt"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "mask": [
        {
         "input": "@crevice",
         "levels": [
          0.15,
          0.8
         ]
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#4a4038",
       "amount": 0.85
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.3,
        "octaves": 4,
        "seed": "moss"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.08
       },
       "mask": [
        {
         "input": "@mossWhere",
         "levels": [
          0.45,
          0.9
         ]
        }
       ]
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "ramp": [
        [
         0,
         "@mossA"
        ],
        [
         1,
         "@mossB"
        ]
       ],
       "mask": "moss"
      },
      {
       "name": "moss-bump",
       "from": "moss",
       "target": "bump",
       "depth": 0.008
      },
      {
       "name": "moss-matte",
       "from": "moss",
       "target": "roughness",
       "value": 0.98
      }
     ]
    }
   }
  ]
 },
 "stone:limestone": {
  "id": "rock-limestone",
  "name": "Limestone",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-11",
    "label": "First draft",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "rock-limestone",
     "base": {
      "color": "@bedColour",
      "roughness": 0.86
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "tile": {
      "size": 0.8,
      "depth": 0.003,
      "chroma": 0.8
     },
     "layers": [
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 0.5,
        "octaves": 3,
        "seed": "mottle"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#bdb8ac"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "bedding",
       "noise": {
        "type": "bands",
        "axis": "@strataAxis",
        "wobble": 1.5,
        "scale": 3.2,
        "seed": "bedding"
       },
       "remap": {
        "threshold": 0.08,
        "soft": 0.04
       }
      },
      {
       "name": "bedding-colour",
       "from": "bedding",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#6f6a60"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "bedding-bump",
       "from": "bedding",
       "target": "bump",
       "depth": 0.012
      },
      {
       "name": "grikes",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         0.5,
         0.15,
         0.5
        ],
        "jitter": 0.85,
        "seed": "grikes"
       },
       "remap": [
        {
         "threshold": 0.04,
         "soft": 0.02
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "grike-colour",
       "from": "grikes",
       "target": "color",
       "blend": "multiply",
       "color": "#3e3a33",
       "amount": 0.85
      },
      {
       "name": "grike-bump",
       "from": "grikes",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.03
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 18,
        "octaves": 3,
        "seed": "grain"
       },
       "cache": true,
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cfcbc2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "cache": true,
       "target": "bump",
       "depth": 0.002
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 9,
        "seed": "pits"
       },
       "cache": true,
       "remap": [
        {
         "threshold": 0.16,
         "soft": 0.05
        },
        {
         "invert": true
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#7a7468",
       "amount": 0.55
      },
      {
       "name": "pit-bump",
       "from": "pits",
       "cache": true,
       "target": "bump",
       "blend": "subtract",
       "depth": 0.006
      },
      {
       "name": "streaks",
       "noise": {
        "type": "fbm",
        "scale": [
         2,
         0.18,
         2
        ],
        "octaves": 4,
        "seed": "streaks"
       },
       "remap": {
        "levels": [
         0.5,
         0.85
        ]
       },
       "mask": [
        {
         "input": "@up",
         "threshold": 0.5,
         "soft": 0.2,
         "invert": true
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#4e4a44",
       "amount": 0.6
      },
      {
       "name": "dirt",
       "noise": {
        "type": "fbm",
        "scale": 2.5,
        "octaves": 3,
        "seed": "dirt"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "mask": [
        {
         "input": "@crevice",
         "levels": [
          0.15,
          0.8
         ]
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#5d5446",
       "amount": 0.8
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.1,
        "octaves": 4,
        "seed": "moss"
       },
       "remap": {
        "threshold": 0.42,
        "soft": 0.08
       },
       "mask": [
        {
         "input": "@mossWhere",
         "levels": [
          0.2,
          0.6
         ]
        }
       ]
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "ramp": [
        [
         0,
         "@mossA"
        ],
        [
         1,
         "@mossB"
        ]
       ],
       "mask": "moss"
      },
      {
       "name": "moss-bump",
       "from": "moss",
       "target": "bump",
       "depth": 0.012
      },
      {
       "name": "moss-matte",
       "from": "moss",
       "target": "roughness",
       "value": 0.98
      }
     ]
    }
   }
  ]
 },
 "stone:strata": {
  "id": "rock-strata",
  "name": "Strata rock",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-11",
    "label": "The kit's rock",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "rock",
     "base": {
      "color": "@bedColour",
      "roughness": 0.92
     },
     "bump": {
      "strength": 1
     },
     "layers": [
      {
       "name": "strata",
       "noise": {
        "type": "bands",
        "axis": "@strataAxis",
        "wobble": 2.2,
        "scale": 2.2
       }
      },
      {
       "name": "strata-colour",
       "from": "strata",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.1,
         "#cfc8bd"
        ],
        [
         0.5,
         "#ffffff"
        ],
        [
         0.9,
         "#ebe6dc"
        ]
       ]
      },
      {
       "name": "strata-bump",
       "from": "strata",
       "remap": {
        "levels": [
         0.05,
         0.35
        ]
       },
       "target": "bump",
       "depth": 0.01,
       "amount": "@relief"
      },
      {
       "name": "laminae-zones",
       "noise": {
        "type": "fbm",
        "scale": [
         0.6,
         1.4,
         0.6
        ],
        "octaves": 2,
        "seed": "lam-zones"
       },
       "remap": {
        "levels": [
         0.42,
         0.62
        ]
       }
      },
      {
       "name": "laminae",
       "noise": {
        "type": "bands",
        "axis": "@strataAxis",
        "wobble": 3.5,
        "scale": 9,
        "seed": "laminae"
       },
       "mask": "laminae-zones",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0.2,
         "#d6d0c6"
        ],
        [
         0.6,
         "#ffffff"
        ]
       ],
       "amount": 0.8
      },
      {
       "name": "ledge-bump",
       "input": "@ledge",
       "target": "bump",
       "depth": 0.05,
       "amount": "@relief"
      },
      {
       "name": "crack-zones",
       "noise": {
        "type": "fbm",
        "scale": 0.4,
        "octaves": 2,
        "seed": "zones"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.08
       }
      },
      {
       "name": "cracks",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         0.55,
         0.2,
         0.55
        ],
        "jitter": 1,
        "warp": {
         "amount": 0.1,
         "scale": 0.9
        }
       },
       "remap": [
        {
         "threshold": 0.03,
         "soft": 0.02
        },
        {
         "invert": true
        }
       ],
       "mask": "crack-zones"
      },
      {
       "name": "crack-colour",
       "from": "cracks",
       "target": "color",
       "blend": "multiply",
       "color": "#3a312a",
       "amount": "@cracks"
      },
      {
       "name": "crack-bump",
       "from": "cracks",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.02,
       "amount": "@cracks"
      },
      {
       "name": "hairlines",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         2,
         0.9,
         2
        ],
        "jitter": 1,
        "seed": "hair",
        "warp": {
         "amount": 0.1,
         "scale": 1.3
        }
       },
       "remap": [
        {
         "threshold": 0.018,
         "soft": 0.012
        },
        {
         "invert": true
        }
       ],
       "mask": {
        "layer": "crack-zones",
        "invert": true
       }
      },
      {
       "name": "hair-colour",
       "from": "hairlines",
       "target": "color",
       "blend": "multiply",
       "color": "#857b70",
       "amount": "@cracks"
      },
      {
       "name": "hair-bump",
       "from": "hairlines",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.004,
       "amount": "@cracks"
      },
      {
       "name": "grit",
       "noise": {
        "type": "fbm",
        "scale": 22,
        "octaves": 3,
        "seed": "grit"
       },
       "target": "bump",
       "depth": 0.002
      },
      {
       "name": "grit-tone",
       "from": "grit",
       "target": "color",
       "blend": "overlay",
       "ramp": [
        [
         0.3,
         "#9a9a9a"
        ],
        [
         0.7,
         "#c8c8c8"
        ]
       ],
       "amount": 0.6
      },
      {
       "name": "stain",
       "noise": {
        "type": "fbm",
        "scale": [
         0.9,
         2.2,
         0.9
        ],
        "octaves": 4,
        "seed": "stain"
       },
       "remap": {
        "levels": [
         0.35,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#a59a8c"
        ]
       ],
       "amount": 0.7
      },
      {
       "name": "dust",
       "noise": {
        "type": "fbm",
        "scale": 1.7,
        "octaves": 3,
        "seed": "dust"
       },
       "remap": {
        "levels": [
         0.35,
         0.65
        ]
       },
       "mask": [
        {
         "input": "@up",
         "threshold": 0.72,
         "soft": 0.14
        }
       ],
       "target": "color",
       "color": "@dustColour",
       "amount": "@dust"
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.1,
        "octaves": 4,
        "seed": "moss"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.07
       },
       "mask": [
        {
         "input": "@mossWhere",
         "levels": [
          0.25,
          0.7
         ]
        }
       ]
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "ramp": [
        [
         0,
         "@mossA"
        ],
        [
         1,
         "@mossB"
        ]
       ],
       "amount": "@moss",
       "mask": "moss"
      },
      {
       "name": "moss-bump",
       "from": "moss",
       "target": "bump",
       "depth": 0.006,
       "amount": "@moss"
      },
      {
       "name": "moss-matte",
       "from": "moss",
       "target": "roughness",
       "value": 0.98,
       "amount": "@moss"
      }
     ]
    }
   }
  ]
 },
 "metal:rusted": {
  "id": "rusted-steel",
  "name": "Rusted steel",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "rusted-steel",
     "base": {
      "color": "#9b8b95",
      "roughness": 0.6234,
      "metalness": 0.85
     },
     "bump": {
      "strength": 3
     },
     "filter": true,
     "layers": [
      {
       "name": "steel-brush",
       "noise": {
        "type": "fbm",
        "scale": 60,
        "octaves": 2,
        "seed": "rs-brush",
        "stretch": {
         "axis": [
          1,
          0,
          0
         ],
         "k": 0.04
        }
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#9b9a98"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "rust",
       "noise": {
        "type": "fbm",
        "scale": 2.526,
        "octaves": 5,
        "seed": "rs-rust",
        "gain": 0.55
       },
       "remap": {
        "threshold": 0.5477,
        "soft": 0.16
       }
      },
      {
       "name": "rust-colour",
       "noise": {
        "type": "fbm",
        "scale": 8.644,
        "octaves": 4,
        "seed": "rs-rc"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "ramp": [
        [
         0,
         "#723b21"
        ],
        [
         0.5,
         "#f5813a"
        ],
        [
         1,
         "#ffff6b"
        ]
       ],
       "mask": "rust"
      },
      {
       "name": "rust-flake",
       "noise": {
        "type": "fbm",
        "scale": 47.44,
        "octaves": 3,
        "seed": "rs-flake"
       },
       "mask": "rust",
       "target": "bump",
       "depth": 0.007941
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 154.7,
        "jitter": 1,
        "seed": "rs-pits"
       },
       "remap": [
        {
         "threshold": 0.13,
         "soft": 0.05
        },
        {
         "invert": true
        }
       ],
       "mask": "rust"
      },
      {
       "name": "pit-colour",
       "from": "pits",
       "target": "color",
       "blend": "multiply",
       "color": "#2a170b",
       "amount": 0.95
      },
      {
       "name": "pit-bump",
       "from": "pits",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.001268
      },
      {
       "name": "rust-rough",
       "from": "rust",
       "target": "roughness",
       "value": 0.8472
      },
      {
       "name": "rust-metal",
       "from": "rust",
       "target": "metalness",
       "value": 0.05
      },
      {
       "name": "drips",
       "noise": {
        "type": "fbm",
        "scale": [
         4,
         0.4,
         4
        ],
        "octaves": 4,
        "seed": "rs-drips"
       },
       "remap": {
        "levels": [
         0.5,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "color": "#70401f",
       "amount": 0.09784
      }
     ]
    }
   }
  ]
 },
 "foam": {
  "id": "sea-foam",
  "name": "Sea foam",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.01,
     "value": 0.03,
     "roughness": 0.03,
     "wet": [
      0,
      0
     ]
    },
    "stack": {
     "name": "sea-foam",
     "base": {
      "color": "#083436",
      "roughness": 0.2301
     },
     "bump": {
      "strength": 1.55
     },
     "filter": true,
     "layers": [
      {
       "name": "clumps",
       "noise": {
        "type": "fbm",
        "scale": 8,
        "octaves": 5,
        "seed": "sf-c",
        "gain": 0.55
       },
       "remap": {
        "threshold": 0.4517,
        "soft": 0.05
       }
      },
      {
       "name": "foam-colour",
       "from": "clumps",
       "target": "color",
       "color": "#fffffe",
       "amount": 0.827
      },
      {
       "name": "bubbles",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 16.14,
        "jitter": 1,
        "seed": "sf-b"
       },
       "remap": [
        {
         "levels": [
          0,
          0.8
         ]
        },
        {
         "invert": true
        }
       ],
       "mask": "clumps"
      },
      {
       "name": "bubble-bump",
       "from": "bubbles",
       "target": "bump",
       "depth": 0.004689
      },
      {
       "name": "bubble-edges",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": 16.14,
        "jitter": 1,
        "seed": "sf-b"
       },
       "remap": [
        {
         "threshold": 0.06,
         "soft": 0.05
        },
        {
         "invert": true
        }
       ],
       "mask": "clumps"
      },
      {
       "name": "bubble-edge-colour",
       "from": "bubble-edges",
       "target": "color",
       "blend": "multiply",
       "color": "#bccdcc",
       "amount": 0.7738
      },
      {
       "name": "fine",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 106.4,
        "jitter": 1,
        "seed": "sf-f"
       },
       "remap": [
        {
         "levels": [
          0,
          0.8
         ]
        },
        {
         "invert": true
        }
       ],
       "mask": "clumps"
      },
      {
       "name": "fine-bump",
       "from": "fine",
       "target": "bump",
       "depth": 0.0006127
      },
      {
       "name": "foam-rough",
       "from": "clumps",
       "target": "roughness",
       "value": 0.6703
      },
      {
       "name": "pockets",
       "noise": {
        "type": "fbm",
        "scale": 3.748,
        "octaves": 3,
        "seed": "sf-p"
       },
       "remap": {
        "threshold": 0.62,
        "soft": 0.08
       },
       "target": "color",
       "blend": "multiply",
       "color": "#6c9a9a",
       "amount": 0.1526
      }
     ]
    }
   }
  ]
 },
 "roof:slate": {
  "id": "slate-roof",
  "name": "Slate",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-15",
    "label": "Procedural: written for architecture",
    "render": "thumb.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "slate-roof",
     "space": "world",
     "base": {
      "color": "#6b717c",
      "roughness": 0.62
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "tone",
       "noise": {
        "type": "fbm",
        "scale": 0.3,
        "octaves": 3,
        "seed": "sl-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d2d2d6"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "hue",
       "noise": {
        "type": "fbm",
        "scale": 0.7,
        "octaves": 3,
        "seed": "sl-h"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#f0e2f0"
        ],
        [
         0.5,
         "#ffffff"
        ],
        [
         1,
         "#e0efe6"
        ]
       ]
      },
      {
       "name": "cleft",
       "noise": {
        "type": "fbm",
        "scale": 14,
        "octaves": 3,
        "seed": "sl-c",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 3
        }
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d4d6da"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "cleft-bump",
       "from": "cleft",
       "target": "bump",
       "depth": 0.0004
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 60,
        "octaves": 2,
        "seed": "sl-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#dcdcdc"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 3.2,
        "octaves": 4,
        "seed": "sl-l"
       },
       "remap": {
        "threshold": 0.74,
        "soft": 0.05
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#a8a47e",
       "amount": 0.55
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.0005
      },
      {
       "name": "lichen-rough",
       "from": "lichen",
       "target": "roughness",
       "value": 0.95
      }
     ]
    }
   }
  ]
 },
 "roof:stone-slate": {
  "id": "stone-slate-roof",
  "name": "Stone slate",
  "category": "material",
  "current": 2,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-18",
    "label": "Procedural: written for architecture",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "stone-slate-roof",
     "space": "world",
     "base": {
      "color": "#6f6252",
      "roughness": 0.9
     },
     "bump": {
      "strength": 1.4
     },
     "filter": true,
     "layers": [
      {
       "name": "tone",
       "noise": {
        "type": "fbm",
        "scale": 0.35,
        "octaves": 3,
        "seed": "ss-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c4bcb0"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "hue",
       "noise": {
        "type": "fbm",
        "scale": 0.9,
        "octaves": 3,
        "seed": "ss-h"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#f4e2cc"
        ],
        [
         0.5,
         "#ffffff"
        ],
        [
         1,
         "#e2e6d4"
        ]
       ]
      },
      {
       "name": "cleft",
       "noise": {
        "type": "fbm",
        "scale": 6,
        "octaves": 4,
        "seed": "ss-c"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cfc9bf"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "cleft-bump",
       "from": "cleft",
       "target": "bump",
       "depth": 0.0012
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 40,
        "octaves": 2,
        "seed": "ss-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d8d4cc"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.0003
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 6,
        "octaves": 4,
        "seed": "ss-l"
       },
       "remap": {
        "threshold": 0.72,
        "soft": 0.06
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#aca686",
       "amount": 0.42
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.0006
      },
      {
       "name": "yellow",
       "noise": {
        "type": "fbm",
        "scale": 9,
        "octaves": 3,
        "seed": "ss-y"
       },
       "remap": {
        "threshold": 0.84,
        "soft": 0.04
       }
      },
      {
       "name": "yellow-colour",
       "from": "yellow",
       "target": "color",
       "color": "#a8924a",
       "amount": 0.38
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.4,
        "octaves": 4,
        "seed": "ss-m"
       },
       "remap": {
        "threshold": 0.74,
        "soft": 0.08
       }
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "color": "#3f4a26",
       "amount": 0.55
      },
      {
       "name": "moss-rough",
       "from": "moss",
       "target": "roughness",
       "value": 0.97
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-19",
    "label": "Procedural: new look",
    "render": "thumb.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "stone-slate-roof",
     "space": "world",
     "base": {
      "color": "#645f57",
      "roughness": 0.9
     },
     "bump": {
      "strength": 1.4
     },
     "filter": true,
     "layers": [
      {
       "name": "tone",
       "noise": {
        "type": "fbm",
        "scale": 0.35,
        "octaves": 3,
        "seed": "ss-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c4bcb0"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "hue",
       "noise": {
        "type": "fbm",
        "scale": 0.9,
        "octaves": 3,
        "seed": "ss-h"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#eee8dc"
        ],
        [
         0.5,
         "#ffffff"
        ],
        [
         1,
         "#dde2d6"
        ]
       ]
      },
      {
       "name": "cleft",
       "noise": {
        "type": "fbm",
        "scale": 6,
        "octaves": 4,
        "seed": "ss-c"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cfc9bf"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "cleft-bump",
       "from": "cleft",
       "target": "bump",
       "depth": 0.0012
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 40,
        "octaves": 2,
        "seed": "ss-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d8d4cc"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.0003
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 6,
        "octaves": 4,
        "seed": "ss-l"
       },
       "remap": {
        "threshold": 0.68,
        "soft": 0.06
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#a0a38e",
       "amount": 0.5
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.0006
      },
      {
       "name": "yellow",
       "noise": {
        "type": "fbm",
        "scale": 9,
        "octaves": 3,
        "seed": "ss-y"
       },
       "remap": {
        "threshold": 0.84,
        "soft": 0.04
       }
      },
      {
       "name": "yellow-colour",
       "from": "yellow",
       "target": "color",
       "color": "#a39a5a",
       "amount": 0.3
      },
      {
       "name": "moss",
       "noise": {
        "type": "fbm",
        "scale": 1.4,
        "octaves": 4,
        "seed": "ss-m"
       },
       "remap": {
        "threshold": 0.74,
        "soft": 0.08
       }
      },
      {
       "name": "moss-colour",
       "from": "moss",
       "target": "color",
       "color": "#3f4a26",
       "amount": 0.55
      },
      {
       "name": "moss-rough",
       "from": "moss",
       "target": "roughness",
       "value": 0.97
      }
     ]
    }
   }
  ]
 },
 "roof:tiles": {
  "id": "terracotta-roof-tiles",
  "name": "Terracotta roof tiles",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "terracotta-roof-tiles",
     "base": {
      "color": "#b5603a",
      "roughness": 0.7057
     },
     "bump": {
      "strength": 0.7238
     },
     "filter": true,
     "layers": [
      {
       "name": "tile-tint",
       "noise": {
        "type": "voronoi",
        "scale": [
         10.12,
         12.65,
         10.12
        ],
        "jitter": 0.09727,
        "seed": "tt-tiles"
       },
       "target": "color",
       "ramp": [
        [
         0,
         "#d0803f"
        ],
        [
         0.5,
         "#efb279"
        ],
        [
         1,
         "#fffff7"
        ]
       ]
      },
      {
       "name": "joints",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         10.12,
         12.65,
         10.12
        ],
        "jitter": 0.09727,
        "seed": "tt-tiles"
       },
       "remap": [
        {
         "threshold": 0.02201,
         "soft": 0.04
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "joint-colour",
       "from": "joints",
       "target": "color",
       "blend": "multiply",
       "color": "#3a1e12",
       "amount": 0.8702
      },
      {
       "name": "joint-bump",
       "from": "joints",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.01331
      },
      {
       "name": "dome",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": [
         10.12,
         12.65,
         10.12
        ],
        "jitter": 0.09727,
        "seed": "tt-tiles"
       },
       "remap": [
        {
         "levels": [
          0,
          0.7
         ]
        },
        {
         "invert": true
        }
       ],
       "target": "bump",
       "depth": 0.01335
      },
      {
       "name": "courses",
       "noise": {
        "type": "bands",
        "axis": [
         0,
         1,
         0
        ],
        "scale": 8.538,
        "wobble": 0.05,
        "seed": "tt-courses"
       },
       "remap": {
        "threshold": 0.07,
        "soft": 0.05
       }
      },
      {
       "name": "course-colour",
       "from": "courses",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#3a1f1a"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "soot",
       "noise": {
        "type": "fbm",
        "scale": 0.6469,
        "octaves": 4,
        "seed": "tt-soot"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ac9d8e"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "moss-zones",
       "noise": {
        "type": "fbm",
        "scale": 3,
        "octaves": 3,
        "seed": "tt-mz"
       },
       "remap": {
        "threshold": 0.62,
        "soft": 0.06
       }
      },
      {
       "name": "moss",
       "from": "moss-zones",
       "target": "color",
       "color": "#7c8a52",
       "amount": 0.4961
      },
      {
       "name": "grit",
       "noise": {
        "type": "fbm",
        "scale": 108,
        "octaves": 3,
        "seed": "tt-grit"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d0b8a0"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grit-bump",
       "from": "grit",
       "target": "bump",
       "depth": 0.0008
      }
     ]
    }
   }
  ]
 },
 "roof:thatch": {
  "id": "thatch",
  "name": "Thatch",
  "category": "material",
  "current": 2,
  "merged": [
   "material-windmill-thatch"
  ],
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "thatch",
     "base": {
      "color": "#ffffc8",
      "roughness": 0.95
     },
     "bump": {
      "strength": 3
     },
     "filter": true,
     "layers": [
      {
       "name": "bundles",
       "noise": {
        "type": "fbm",
        "scale": [
         40,
         40,
         40
        ],
        "octaves": 3,
        "seed": "th-bundles",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.1005
        }
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#8c6d3e"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "bundle-bump",
       "from": "bundles",
       "target": "bump",
       "depth": 0.003674
      },
      {
       "name": "strands",
       "noise": {
        "type": "fbm",
        "scale": [
         140.4,
         140.4,
         140.4
        ],
        "octaves": 3,
        "seed": "th-strands",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.04482
        }
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffe49a"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "strand-bump",
       "from": "strands",
       "target": "bump",
       "depth": 0.002468
      },
      {
       "name": "gaps",
       "noise": {
        "type": "fbm",
        "scale": [
         25,
         25,
         25
        ],
        "octaves": 3,
        "seed": "th-gaps",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.1
        }
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.08
       }
      },
      {
       "name": "gap-colour",
       "from": "gaps",
       "target": "color",
       "blend": "multiply",
       "color": "#2a2014",
       "amount": 0.95
      },
      {
       "name": "gap-bump",
       "from": "gaps",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.01462
      },
      {
       "name": "age",
       "noise": {
        "type": "fbm",
        "scale": 0.7041,
        "octaves": 4,
        "seed": "th-age"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#fffad4"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-12",
    "label": "Foundry re-tune",
    "render": "versions/v2.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "thatch",
     "base": {
      "color": "#fff593",
      "roughness": 0.95
     },
     "bump": {
      "strength": 1.355
     },
     "filter": true,
     "layers": [
      {
       "name": "bundles",
       "noise": {
        "type": "fbm",
        "scale": [
         33.71,
         33.71,
         33.71
        ],
        "octaves": 3,
        "seed": "th-bundles",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.03294
        }
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#7c6530"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "bundle-bump",
       "from": "bundles",
       "target": "bump",
       "depth": 0.002227
      },
      {
       "name": "strands",
       "noise": {
        "type": "fbm",
        "scale": [
         125.9,
         125.9,
         125.9
        ],
        "octaves": 3,
        "seed": "th-strands",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.015
        }
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#f7d590"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "strand-bump",
       "from": "strands",
       "target": "bump",
       "depth": 0.0005
      },
      {
       "name": "gaps",
       "noise": {
        "type": "fbm",
        "scale": [
         61.64,
         61.64,
         61.64
        ],
        "octaves": 3,
        "seed": "th-gaps",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.06
        }
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.06
       }
      },
      {
       "name": "gap-colour",
       "from": "gaps",
       "target": "color",
       "blend": "multiply",
       "color": "#2a2014",
       "amount": 0.95
      },
      {
       "name": "gap-bump",
       "from": "gaps",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.03
      },
      {
       "name": "age",
       "noise": {
        "type": "fbm",
        "scale": 0.9662,
        "octaves": 4,
        "seed": "th-age"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#f0dbc8"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      }
     ]
    }
   }
  ]
 },
 "stone:travertine": {
  "id": "travertine",
  "name": "Travertine",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-19",
    "label": "Procedural: written for architecture",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "travertine",
     "space": "world",
     "base": {
      "color": "#d3c4a4",
      "roughness": 0.84
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "tone",
       "noise": {
        "type": "fbm",
        "scale": 0.35,
        "octaves": 3,
        "seed": "tv-t"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d9d2c6"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "honey",
       "noise": {
        "type": "fbm",
        "scale": 0.5,
        "octaves": 4,
        "seed": "tv-h",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 1.8
        }
       },
       "remap": {
        "levels": [
         0.45,
         0.85
        ]
       }
      },
      {
       "name": "honey-colour",
       "from": "honey",
       "target": "color",
       "color": "#c09a64",
       "amount": 0.45
      },
      {
       "name": "beds",
       "noise": {
        "type": "bands",
        "axis": [
         0,
         1,
         0
        ],
        "wobble": 1.4,
        "scale": 8,
        "seed": "tv-b"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       }
      },
      {
       "name": "beds-colour",
       "from": "beds",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#cdc1aa"
        ],
        [
         1,
         "#ffffff"
        ]
       ],
       "amount": 0.5
      },
      {
       "name": "beds-bump",
       "from": "beds",
       "target": "bump",
       "depth": 0.00075
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": [
         4.5,
         11,
         4.5
        ],
        "jitter": 1,
        "seed": "tv-p"
       },
       "remap": [
        {
         "threshold": 0.09838699100999075,
         "soft": 0.04
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "pit-colour",
       "from": "pits",
       "target": "color",
       "blend": "multiply",
       "color": "#5f5444",
       "amount": 0.6000000000000001
      },
      {
       "name": "pit-bump",
       "from": "pits",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.0048000000000000004
      },
      {
       "name": "pores",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": [
         24,
         50,
         24
        ],
        "jitter": 1,
        "seed": "tv-q"
       },
       "remap": [
        {
         "threshold": 0.1073312629199899,
         "soft": 0.05
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "pore-colour",
       "from": "pores",
       "target": "color",
       "blend": "multiply",
       "color": "#7a6c58",
       "amount": 0.44000000000000006
      },
      {
       "name": "pore-bump",
       "from": "pores",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.00144
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 30,
        "octaves": 3,
        "seed": "tv-g"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#d8d2c8"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.0006
      },
      {
       "name": "streaks",
       "noise": {
        "type": "fbm",
        "scale": [
         2.2,
         0.16,
         2.2
        ],
        "octaves": 4,
        "seed": "tv-s"
       },
       "remap": {
        "levels": [
         0.5,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "color": "#6f6658",
       "amount": 0.3
      },
      {
       "name": "crust",
       "noise": {
        "type": "fbm",
        "scale": 2.4,
        "octaves": 4,
        "seed": "tv-c"
       },
       "remap": {
        "threshold": 0.7,
        "soft": 0.06
       }
      },
      {
       "name": "crust-colour",
       "from": "crust",
       "target": "color",
       "color": "#a5a397",
       "amount": 0.13999999999999999
      },
      {
       "name": "lichen",
       "noise": {
        "type": "fbm",
        "scale": 14,
        "octaves": 3,
        "seed": "tv-l"
       },
       "remap": {
        "threshold": 0.8,
        "soft": 0.03
       }
      },
      {
       "name": "lichen-colour",
       "from": "lichen",
       "target": "color",
       "color": "#2f2d29",
       "amount": 0.26249999999999996
      },
      {
       "name": "lichen-bump",
       "from": "lichen",
       "target": "bump",
       "depth": 0.0004
      }
     ]
    }
   }
  ]
 },
 "timber:weathered": {
  "id": "weathered-timber",
  "name": "Weathered timber",
  "category": "material",
  "current": 2,
  "merged": [
   "material-windmill-timber"
  ],
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "weathered-timber",
     "base": {
      "color": "#ffeac6",
      "roughness": 0.8784
     },
     "bump": {
      "strength": 1.652
     },
     "filter": true,
     "layers": [
      {
       "name": "plank-tint",
       "noise": {
        "type": "voronoi",
        "scale": [
         5.024,
         0.114,
         5.024
        ],
        "jitter": 0.6,
        "seed": "wt-planks"
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#877a60"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "seams",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         5.024,
         0.114,
         5.024
        ],
        "jitter": 0.6,
        "seed": "wt-planks"
       },
       "remap": [
        {
         "threshold": 0.035,
         "soft": 0.02
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "seam-colour",
       "from": "seams",
       "target": "color",
       "blend": "multiply",
       "color": "#2b241c",
       "amount": 0.882
      },
      {
       "name": "seam-bump",
       "from": "seams",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.00456
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": [
         42.63,
         42.63,
         42.63
        ],
        "octaves": 4,
        "seed": "wt-grain",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.02316
        }
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#706952"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.001597
      },
      {
       "name": "check-zones",
       "noise": {
        "type": "fbm",
        "scale": 1.4,
        "octaves": 2,
        "seed": "wt-cz"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.12
       }
      },
      {
       "name": "checks",
       "noise": {
        "type": "ridged",
        "scale": [
         20.26,
         20.26,
         20.26
        ],
        "octaves": 3,
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.04
        },
        "seed": "wt-checks"
       },
       "remap": [
        {
         "levels": [
          0.5,
          1
         ]
        },
        {
         "threshold": 0.6261,
         "soft": 0.06
        }
       ],
       "mask": "check-zones"
      },
      {
       "name": "check-colour",
       "from": "checks",
       "target": "color",
       "blend": "multiply",
       "color": "#2a2118",
       "amount": 0.8334
      },
      {
       "name": "check-bump",
       "from": "checks",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.005
      },
      {
       "name": "silver",
       "noise": {
        "type": "fbm",
        "scale": 0.9913,
        "octaves": 4,
        "seed": "wt-silver"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "color": "#979692",
       "amount": 0.009494
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-12",
    "label": "Foundry re-tune",
    "render": "versions/v2.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "weathered-timber",
     "base": {
      "color": "#d4d6d8",
      "roughness": 0.7756
     },
     "bump": {
      "strength": 0.9231
     },
     "filter": true,
     "layers": [
      {
       "name": "plank-tint",
       "noise": {
        "type": "voronoi",
        "scale": [
         3.744,
         0.085,
         3.744
        ],
        "jitter": 0.6,
        "seed": "wt-planks"
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#edddd5"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "seams",
       "noise": {
        "type": "cells",
        "out": "edge",
        "scale": [
         3.744,
         0.085,
         3.744
        ],
        "jitter": 0.6,
        "seed": "wt-planks"
       },
       "remap": [
        {
         "threshold": 0.035,
         "soft": 0.02
        },
        {
         "invert": true
        }
       ]
      },
      {
       "name": "seam-colour",
       "from": "seams",
       "target": "color",
       "blend": "multiply",
       "color": "#2b241c",
       "amount": 0.8919
      },
      {
       "name": "seam-bump",
       "from": "seams",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.002967
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": [
         90.15,
         90.15,
         90.15
        ],
        "octaves": 4,
        "seed": "wt-grain",
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.07442
        }
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#585e57"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.004823
      },
      {
       "name": "check-zones",
       "noise": {
        "type": "fbm",
        "scale": 1.4,
        "octaves": 2,
        "seed": "wt-cz"
       },
       "remap": {
        "threshold": 0.5,
        "soft": 0.12
       }
      },
      {
       "name": "checks",
       "noise": {
        "type": "ridged",
        "scale": [
         15.43,
         15.43,
         15.43
        ],
        "octaves": 3,
        "stretch": {
         "axis": [
          0,
          1,
          0
         ],
         "k": 0.04
        },
        "seed": "wt-checks"
       },
       "remap": [
        {
         "levels": [
          0.5,
          1
         ]
        },
        {
         "threshold": 0.6886,
         "soft": 0.06
        }
       ],
       "mask": "check-zones"
      },
      {
       "name": "check-colour",
       "from": "checks",
       "target": "color",
       "blend": "multiply",
       "color": "#2a2118",
       "amount": 0.7484
      },
      {
       "name": "check-bump",
       "from": "checks",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.005
      },
      {
       "name": "silver",
       "noise": {
        "type": "fbm",
        "scale": 0.9482,
        "octaves": 4,
        "seed": "wt-silver"
       },
       "remap": {
        "levels": [
         0.3,
         0.75
        ]
       },
       "target": "color",
       "color": "#5b625d",
       "amount": 0
      }
     ]
    }
   }
  ]
 },
 "ground:sand": {
  "id": "wet-sand",
  "name": "Wet sand",
  "category": "material",
  "current": 2,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "wet-sand",
     "base": {
      "color": "#ac9762",
      "roughness": 0.2939
     },
     "bump": {
      "strength": 3
     },
     "filter": true,
     "layers": [
      {
       "name": "ripples",
       "noise": {
        "type": "bands",
        "axis": [
         0.35,
         0,
         1
        ],
        "scale": 29.73,
        "wobble": 1.181,
        "seed": "ws-r"
       },
       "target": "bump",
       "depth": 0.012
      },
      {
       "name": "ripple-tone",
       "from": "ripples",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c4b09b"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 129.1,
        "octaves": 2,
        "seed": "ws-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#c3b790"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.0003
      },
      {
       "name": "damp",
       "noise": {
        "type": "fbm",
        "scale": 3.543,
        "octaves": 4,
        "seed": "ws-d"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       }
      },
      {
       "name": "damp-colour",
       "from": "damp",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#6c5d30"
        ]
       ]
      },
      {
       "name": "damp-gloss",
       "from": "damp",
       "target": "roughness",
       "value": 0.08378
      },
      {
       "name": "pebble-zones",
       "noise": {
        "type": "fbm",
        "scale": 2.2,
        "octaves": 3,
        "seed": "ws-pz"
       },
       "remap": {
        "threshold": 0.58,
        "soft": 0.1
       }
      },
      {
       "name": "pebbles",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 53.67,
        "jitter": 1,
        "seed": "ws-p"
       },
       "remap": [
        {
         "threshold": 0.1,
         "soft": 0.03
        },
        {
         "invert": true
        }
       ],
       "mask": "pebble-zones"
      },
      {
       "name": "pebble-colour",
       "from": "pebbles",
       "target": "color",
       "color": "#cfc4ad",
       "amount": 0.5724
      },
      {
       "name": "pebble-bump",
       "from": "pebbles",
       "target": "bump",
       "depth": 0.008046
      }
     ]
    }
   },
   {
    "v": 2,
    "at": "2026-10-12",
    "label": "Foundry re-tune",
    "render": "versions/v2.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "wet-sand",
     "base": {
      "color": "#986c41",
      "roughness": 0.5499
     },
     "bump": {
      "strength": 2.99
     },
     "filter": true,
     "layers": [
      {
       "name": "ripples",
       "noise": {
        "type": "bands",
        "axis": [
         0.35,
         0,
         1
        ],
        "scale": 11,
        "wobble": 0.7,
        "seed": "ws-r"
       },
       "target": "bump",
       "depth": 0.000966
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 55.58,
        "octaves": 3,
        "seed": "ws-g"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#b49367"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "grain-bump",
       "from": "grain",
       "target": "bump",
       "depth": 0.008354
      },
      {
       "name": "specks",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 73.62,
        "jitter": 1,
        "seed": "ws-sp"
       },
       "remap": [
        {
         "threshold": 0.11,
         "soft": 0.04
        },
        {
         "invert": true
        }
       ],
       "target": "color",
       "color": "#ffffdc",
       "amount": 0.9
      },
      {
       "name": "damp",
       "noise": {
        "type": "fbm",
        "scale": 1.983,
        "octaves": 4,
        "seed": "ws-d"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       }
      },
      {
       "name": "damp-colour",
       "from": "damp",
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#7e6849"
        ]
       ]
      },
      {
       "name": "damp-gloss",
       "from": "damp",
       "target": "roughness",
       "value": 0.2172
      },
      {
       "name": "pebble-zones",
       "noise": {
        "type": "fbm",
        "scale": 2.2,
        "octaves": 3,
        "seed": "ws-pz"
       },
       "remap": {
        "threshold": 0.58,
        "soft": 0.1
       }
      },
      {
       "name": "pebbles",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 18.02,
        "jitter": 1,
        "seed": "ws-p"
       },
       "remap": [
        {
         "threshold": 0.1,
         "soft": 0.03
        },
        {
         "invert": true
        }
       ],
       "mask": "pebble-zones"
      },
      {
       "name": "pebble-colour",
       "from": "pebbles",
       "target": "color",
       "color": "#b89a82",
       "amount": 0.2692
      },
      {
       "name": "pebble-bump",
       "from": "pebbles",
       "target": "bump",
       "depth": 0.002422
      }
     ]
    }
   }
  ]
 },
 "stone:marble": {
  "id": "white-marble",
  "name": "White marble",
  "category": "material",
  "current": 1,
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.03,
     "value": 0.06,
     "roughness": 0.05,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "white-marble",
     "base": {
      "color": "#ffffff",
      "roughness": 0.2551
     },
     "bump": {
      "strength": 1
     },
     "filter": true,
     "layers": [
      {
       "name": "cloud",
       "noise": {
        "type": "fbm",
        "scale": 0.7868,
        "octaves": 5,
        "seed": "wm-c"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#b2acad"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "warm",
       "noise": {
        "type": "fbm",
        "scale": 0.6548,
        "octaves": 3,
        "seed": "wm-w"
       },
       "remap": {
        "levels": [
         0.3,
         0.7
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "veins",
       "noise": {
        "type": "ridged",
        "scale": 1.934,
        "octaves": 4,
        "warp": {
         "amount": 0.5127,
         "scale": 0.5
        },
        "seed": "wm-v"
       },
       "remap": [
        {
         "levels": [
          0.5,
          1
         ]
        },
        {
         "threshold": 0.784,
         "soft": 0.07
        }
       ]
      },
      {
       "name": "vein-colour",
       "from": "veins",
       "target": "color",
       "blend": "multiply",
       "color": "#8c8986",
       "amount": 0.6653
      },
      {
       "name": "fine-veins",
       "noise": {
        "type": "ridged",
        "scale": 5.536,
        "octaves": 3,
        "warp": {
         "amount": 0.5,
         "scale": 1.1
        },
        "seed": "wm-fv"
       },
       "remap": [
        {
         "levels": [
          0.5,
          1
         ]
        },
        {
         "threshold": 0.858,
         "soft": 0.05
        }
       ]
      },
      {
       "name": "fine-colour",
       "from": "fine-veins",
       "target": "color",
       "blend": "multiply",
       "color": "#a8a5a2",
       "amount": 0.1292
      },
      {
       "name": "crystal",
       "noise": {
        "type": "fbm",
        "scale": 23.75,
        "octaves": 3,
        "seed": "wm-x"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ede5e5"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "micro",
       "from": "crystal",
       "target": "bump",
       "depth": 0.0002
      }
     ]
    }
   }
  ]
 },
 "plaster:white": {
  "id": "whitewash-plaster",
  "name": "Whitewash plaster",
  "category": "material",
  "current": 1,
  "merged": [
   "material-windmill-plaster"
  ],
  "versions": [
   {
    "v": 1,
    "at": "2026-10-12",
    "label": "Foundry: tuned against klein",
    "render": "versions/v1.webp",
    "variation": {
     "about": "Every use is an instance (rule C10): each object picks its own values inside these ranges from its seed, through uniforms only (one shader). Small by default: hue and value are a plus-or-minus share, wet a range.",
     "hue": 0.015,
     "value": 0.04,
     "roughness": 0.04,
     "wet": [
      0,
      0.1
     ]
    },
    "stack": {
     "name": "whitewash-plaster",
     "base": {
      "color": "#ffffff",
      "roughness": 0.8107
     },
     "bump": {
      "strength": 1.167
     },
     "filter": true,
     "layers": [
      {
       "name": "mottle",
       "noise": {
        "type": "fbm",
        "scale": 1.201,
        "octaves": 3,
        "seed": "wp-mottle"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#ffffff"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "trowel",
       "noise": {
        "type": "fbm",
        "scale": 3.652,
        "octaves": 2,
        "seed": "wp-trowel"
       },
       "target": "bump",
       "depth": 0.004802
      },
      {
       "name": "lumps",
       "noise": {
        "type": "fbm",
        "scale": 8.386,
        "octaves": 3,
        "seed": "wp-lumps"
       },
       "remap": {
        "levels": [
         0.25,
         0.75
        ]
       },
       "target": "bump",
       "depth": 0.001363
      },
      {
       "name": "grain",
       "noise": {
        "type": "fbm",
        "scale": 250,
        "octaves": 2,
        "seed": "wp-grain"
       },
       "remap": {
        "levels": [
         0.2,
         0.8
        ]
       },
       "target": "color",
       "blend": "multiply",
       "ramp": [
        [
         0,
         "#e2dfd2"
        ],
        [
         1,
         "#ffffff"
        ]
       ]
      },
      {
       "name": "pits",
       "noise": {
        "type": "cells",
        "out": "f1",
        "scale": 18.61,
        "jitter": 1,
        "seed": "wp-pits"
       },
       "remap": [
        {
         "threshold": 0.1,
         "soft": 0.04
        },
        {
         "invert": true
        }
       ],
       "target": "color",
       "blend": "multiply",
       "color": "#8c877d",
       "amount": 0.4832
      },
      {
       "name": "pit-bump",
       "from": "pits",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.0015
      },
      {
       "name": "crack-zones",
       "noise": {
        "type": "fbm",
        "scale": 0.8,
        "octaves": 2,
        "seed": "wp-cz"
       },
       "remap": {
        "threshold": 0.55,
        "soft": 0.1
       }
      },
      {
       "name": "cracks",
       "noise": {
        "type": "ridged",
        "scale": 4.47,
        "octaves": 3,
        "seed": "wp-cracks"
       },
       "remap": [
        {
         "levels": [
          0.4,
          1
         ]
        },
        {
         "threshold": 0.7937,
         "soft": 0.02
        }
       ],
       "mask": "crack-zones"
      },
      {
       "name": "crack-colour",
       "from": "cracks",
       "target": "color",
       "blend": "multiply",
       "color": "#5f5a50",
       "amount": 0
      },
      {
       "name": "crack-bump",
       "from": "cracks",
       "target": "bump",
       "blend": "subtract",
       "depth": 0.002
      },
      {
       "name": "stains",
       "noise": {
        "type": "fbm",
        "scale": [
         1.6,
         0.35,
         1.6
        ],
        "octaves": 4,
        "seed": "wp-stain"
       },
       "remap": {
        "levels": [
         0.5,
         0.85
        ]
       },
       "target": "color",
       "blend": "multiply",
       "color": "#b4aea0",
       "amount": 0.2587
      }
     ]
    }
   }
  ]
 }
};
