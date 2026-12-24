// place-carpets.tuned.js: carpet -> layer -> the density and ratios that plant what place-carpets.js means (meant: the plants a hectare and shares it was solved for; place-carpets-node.mjs fails when that no longer matches).
export const TUNED = {
 "forest-england-oak-bluebell": {
  "canopy": {
   "meant": "60 oak 0.780, ash 0.220",
   "density": 0.7905,
   "ratio": { "oak": 0.7367, "ash": 0.2633 }
  },
  "shrubs": {
   "meant": "120 hazel 0.500, hawthorn 0.300, holly 0.200",
   "density": 0.5486,
   "ratio": { "hazel": 0.3499, "hawthorn": 0.6087, "holly": 0.04141 }
  },
  "spires": {
   "meant": "40 r:botany-flower-foxglove 0.600, r:preset-gap-fern-bracken 0.400",
   "density": 0.0375,
   "ratio": { "r:botany-flower-foxglove": 0.6655, "r:preset-gap-fern-bracken": 0.3345 }
  },
  "accents": {
   "meant": "80 r:botany-flower-bluebell 1.000",
   "density": 0.005627,
   "ratio": { "r:botany-flower-bluebell": 1 }
  }
 },
 "forest-england-beech-hanger": {
  "canopy": {
   "meant": "60 beech 0.840, ash 0.080, yew 0.080",
   "density": 1.064,
   "ratio": { "beech": 0.896, "ash": 0.07867, "yew": 0.02536 }
  },
  "shrubs": {
   "meant": "20 holly 0.700, hawthorn 0.300",
   "density": 0.1612,
   "ratio": { "holly": 0.03066, "hawthorn": 0.9693 }
  },
  "accents": {
   "meant": "40 r:preset-gap-fern-harts-tongue 0.600, r:preset-gap-fern-wall-polypody 0.400",
   "density": 0.0007856,
   "ratio": { "r:preset-gap-fern-harts-tongue": 0.8981, "r:preset-gap-fern-wall-polypody": 0.1019 }
  }
 },
 "forest-england-birch-heath": {
  "canopy": {
   "meant": "60 birch 0.850, scots-pine 0.150",
   "density": 0.5779,
   "ratio": { "birch": 0.8767, "scots-pine": 0.1233 }
  },
  "shrubs": {
   "meant": "150 gorse 0.700, hazel 0.300",
   "density": 0.09597,
   "ratio": { "gorse": 0.3338, "hazel": 0.6662 }
  },
  "accents": {
   "meant": "60 r:botany-flower-foxglove 0.700, r:preset-gap-fern-bracken 0.300",
   "density": 0.04786,
   "ratio": { "r:botany-flower-foxglove": 0.6926, "r:preset-gap-fern-bracken": 0.3074 }
  }
 },
 "forest-england-hazel-coppice": {
  "canopy": {
   "meant": "30 oak 0.850, ash 0.150",
   "density": 0.3745,
   "ratio": { "oak": 0.8084, "ash": 0.1916 }
  },
  "shrubs": {
   "meant": "220 hazel 0.850, hawthorn 0.150",
   "density": 0.6684,
   "ratio": { "hazel": 0.7238, "hawthorn": 0.2762 }
  },
  "spires": {
   "meant": "50 r:botany-flower-foxglove 1.000",
   "density": 0.04834,
   "ratio": { "r:botany-flower-foxglove": 1 }
  },
  "accents": {
   "meant": "80 r:botany-flower-primrose 0.550, r:botany-flower-wood-anemone 0.450",
   "density": 0.00117,
   "ratio": { "r:botany-flower-primrose": 0.3222, "r:botany-flower-wood-anemone": 0.6778 }
  }
 },
 "forest-england-alder-riverside": {
  "canopy": {
   "meant": "80 alder 0.600, willow 0.250, birch 0.150",
   "density": 0.7928,
   "ratio": { "alder": 0.6474, "willow": 0.2164, "birch": 0.1362 }
  },
  "shrubs": {
   "meant": "100 hazel 0.500, hawthorn 0.300, elder 0.200",
   "density": 0.6215,
   "ratio": { "hazel": 0.2572, "hawthorn": 0.4192, "elder": 0.3236 }
  },
  "accents": {
   "meant": "100 r:botany-flower-forget-me-not 0.400, r:botany-flower-cow-parsley 0.400, r:preset-gap-fern-harts-tongue 0.200",
   "density": 0.02041,
   "ratio": { "r:botany-flower-forget-me-not": 0.001413, "r:botany-flower-cow-parsley": 0.9986, "r:preset-gap-fern-harts-tongue": 0.00002125 }
  }
 },
 "forest-england-caledonian-pine": {
  "canopy": {
   "meant": "85 scots-pine 0.820, birch 0.180",
   "density": 0.7171,
   "ratio": { "scots-pine": 0.8017, "birch": 0.1983 }
  },
  "shrubs": {
   "meant": "80 yew 0.600, hawthorn 0.400",
   "density": 0.3231,
   "ratio": { "yew": 0.009376, "hawthorn": 0.9906 }
  },
  "bracken": {
   "meant": "20 r:preset-gap-fern-bracken 1.000",
   "density": 0.02536,
   "ratio": { "r:preset-gap-fern-bracken": 1 }
  },
  "accents": {
   "meant": "45 r:botany-flower-grass-tufted-hair 1.000",
   "density": 0.0005485,
   "ratio": { "r:botany-flower-grass-tufted-hair": 1 }
  }
 },
 "forest-greece-aleppo-coast": {
  "canopy": {
   "meant": "100 aleppo-pine 0.740, stone-pine 0.180, cypress 0.080",
   "density": 0.6526,
   "ratio": { "aleppo-pine": 0.6132, "stone-pine": 0.367, "cypress": 0.01979 }
  },
  "shrubs": {
   "meant": "180 myrtle 0.450, lentisk 0.250, kermes-oak 0.200, oleander 0.100",
   "density": 0.2742,
   "ratio": { "myrtle": 0.5365, "lentisk": 0.293, "kermes-oak": 0.09204, "oleander": 0.0784 }
  },
  "accents": {
   "meant": "120 cistus 0.650, greek-sage 0.350",
   "density": 0.04418,
   "ratio": { "cistus": 0.9266, "greek-sage": 0.07342 }
  }
 },
 "forest-greece-olive-grove": {
  "canopy": {
   "meant": "200 olive 1.000",
   "density": 0.3903,
   "ratio": { "olive": 1 }
  },
  "shrubs": {
   "meant": "20 lentisk 1.000",
   "density": 0.1308,
   "ratio": { "lentisk": 1 }
  },
  "accents": {
   "meant": "150 r:botany-flower-daisy 0.600, r:botany-flower-clover 0.400",
   "density": 0.006063,
   "ratio": { "r:botany-flower-daisy": 0.9877, "r:botany-flower-clover": 0.01232 }
  }
 },
 "forest-greece-maquis": {
  "canopy": {
   "meant": "60 oak 0.880, cypress 0.120",
   "density": 0.6789,
   "ratio": { "oak": 0.977, "cypress": 0.02296 }
  },
  "shrubs": {
   "meant": "320 myrtle 0.300, kermes-oak 0.250, strawberry-tree 0.200, lentisk 0.150, oleander 0.100",
   "density": 0.3911,
   "ratio": { "myrtle": 0.2421, "kermes-oak": 0.09337, "strawberry-tree": 0.4856, "lentisk": 0.1162, "oleander": 0.0627 }
  },
  "accents": {
   "meant": "120 cistus 0.550, greek-sage 0.450",
   "density": 0.05436,
   "ratio": { "cistus": 0.8947, "greek-sage": 0.1053 }
  }
 },
 "forest-greece-plane-gorge": {
  "canopy": {
   "meant": "55 plane 0.600, alder 0.250, willow 0.150",
   "density": 0.8557,
   "ratio": { "plane": 0.7671, "alder": 0.1344, "willow": 0.09844 }
  },
  "shrubs": {
   "meant": "140 oleander 0.650, hazel 0.350",
   "density": 0.2937,
   "ratio": { "oleander": 0.09842, "hazel": 0.9016 }
  },
  "accents": {
   "meant": "60 r:botany-flower-forget-me-not 0.450, r:preset-gap-fern-harts-tongue 0.350, r:preset-gap-fern-maidenhair 0.200",
   "density": 0.004416,
   "ratio": { "r:botany-flower-forget-me-not": 0.01496, "r:preset-gap-fern-harts-tongue": 0.02067, "r:preset-gap-fern-maidenhair": 0.9644 }
  }
 },
 "forest-greece-mountain-fir": {
  "canopy": {
   "meant": "90 greek-fir 0.650, scots-pine 0.350",
   "density": 0.8824,
   "ratio": { "greek-fir": 0.7392, "scots-pine": 0.2608 }
  },
  "shrubs": {
   "meant": "60 yew 0.650, hawthorn 0.350",
   "density": 0.09765,
   "ratio": { "yew": 0.1187, "hawthorn": 0.8813 }
  },
  "accents": {
   "meant": "100 r:botany-flower-gentian 1.000",
   "density": 0.0006227,
   "ratio": { "r:botany-flower-gentian": 1 }
  }
 },
 "forest-greece-phrygana": {
  "canopy": {
   "meant": "14 olive 0.750, aleppo-pine 0.250",
   "density": 0.03626,
   "ratio": { "olive": 0.384, "aleppo-pine": 0.616 }
  },
  "shrubs": {
   "meant": "40 kermes-oak 0.700, lentisk 0.300",
   "density": 0.01551,
   "ratio": { "kermes-oak": 0.3448, "lentisk": 0.6552 }
  },
  "accents": {
   "meant": "450 spiny-burnet 0.400, cistus 0.250, greek-sage 0.270, thyme 0.080",
   "density": 0.03419,
   "ratio": { "spiny-burnet": 0.02459, "cistus": 0.6106, "greek-sage": 0.1817, "thyme": 0.1832 }
  }
 },
 "forest-rainforest-amazon-kapok": {
  "canopy": {
   "meant": "45 kapok 0.120, stilt-palm 0.200, rainforest-hardwood 0.300, strangler-fig 0.160, cecropia 0.220",
   "density": 1.39,
   "ratio": { "kapok": 0.2747, "stilt-palm": 0.09537, "rainforest-hardwood": 0.332, "strangler-fig": 0.187, "cecropia": 0.111 }
  },
  "shrubs": {
   "meant": "110 heliconia 0.220, tree-fern 0.220, monstera 0.220, psychotria 0.200, banana 0.140",
   "density": 0.1708,
   "ratio": { "heliconia": 0.03948, "tree-fern": 0.6767, "monstera": 0.01086, "psychotria": 0.01364, "banana": 0.2593 }
  },
  "accents": {
   "meant": "200 calathea 0.410, anthurium 0.120, bromeliad 0.180, jungle-fern 0.290",
   "density": 0.04842,
   "ratio": { "calathea": 0.1076, "anthurium": 0.02733, "bromeliad": 0.09865, "jungle-fern": 0.7664 }
  }
 },
 "forest-rainforest-borneo-dipterocarp": {
  "canopy": {
   "meant": "25 dipterocarp 0.400, rainforest-hardwood 0.400, strangler-fig 0.200",
   "density": 1.455,
   "ratio": { "dipterocarp": 0.6575, "rainforest-hardwood": 0.1866, "strangler-fig": 0.1558 }
  },
  "shrubs": {
   "meant": "110 understory-fan-palm 0.350, rattan 0.150, elephant-ear 0.200, tree-fern 0.150, dieffenbachia 0.150",
   "density": 0.2045,
   "ratio": { "understory-fan-palm": 0.06004, "rattan": 0.7911, "elephant-ear": 0.01511, "tree-fern": 0.126, "dieffenbachia": 0.007733 }
  },
  "rafflesia": {
   "meant": "7 rafflesia 1.000",
   "density": 0.0008374,
   "ratio": { "rafflesia": 1 }
  },
  "accents": {
   "meant": "180 pitcher-plant 0.211, forest-begonia 0.211, birds-nest-fern 0.263, caladium 0.105, jungle-fern 0.211",
   "density": 0.0362,
   "ratio": { "pitcher-plant": 0.009825, "forest-begonia": 0.004904, "birds-nest-fern": 0.1824, "caladium": 0.001299, "jungle-fern": 0.8016 }
  }
 },
 "forest-rainforest-river-heliconia": {
  "canopy": {
   "meant": "45 cecropia 0.400, stilt-palm 0.150, strangler-fig 0.150, rainforest-hardwood 0.300",
   "density": 0.7305,
   "ratio": { "cecropia": 0.1822, "stilt-palm": 0.0453, "strangler-fig": 0.2909, "rainforest-hardwood": 0.4815 }
  },
  "shrubs": {
   "meant": "100 banana 0.350, heliconia 0.350, elephant-ear 0.300",
   "density": 0.1904,
   "ratio": { "banana": 0.8707, "heliconia": 0.08275, "elephant-ear": 0.04655 }
  },
  "accents": {
   "meant": "140 calathea 0.300, anthurium 0.150, caladium 0.150, sword-fern 0.200, jungle-fern 0.200",
   "density": 0.02848,
   "ratio": { "calathea": 0.1416, "anthurium": 0.04758, "caladium": 0.002579, "sword-fern": 0.07676, "jungle-fern": 0.7315 }
  }
 },
 "forest-rainforest-clearing-bamboo": {
  "canopy": {
   "meant": "60 bamboo 0.300, cecropia 0.300, oil-palm 0.200, rainforest-hardwood 0.200",
   "density": 0.5235,
   "ratio": { "bamboo": 0.2883, "cecropia": 0.3637, "oil-palm": 0.06856, "rainforest-hardwood": 0.2794 }
  },
  "shrubs": {
   "meant": "100 banana 0.450, rattan 0.150, heliconia 0.250, monstera 0.150",
   "density": 0.3575,
   "ratio": { "banana": 0.1691, "rattan": 0.8077, "heliconia": 0.01803, "monstera": 0.005235 }
  },
  "accents": {
   "meant": "110 seedling-bank 0.300, calathea 0.200, caladium 0.150, jungle-fern 0.250, spikemoss 0.100",
   "density": 0.02673,
   "ratio": { "seedling-bank": 0.1484, "calathea": 0.0415, "caladium": 0.001532, "jungle-fern": 0.8085, "spikemoss": 0.00007292 }
  }
 },
 "forest-rainforest-cloud-tree-fern": {
  "canopy": {
   "meant": "45 rainforest-hardwood 0.700, strangler-fig 0.300",
   "density": 0.6558,
   "ratio": { "rainforest-hardwood": 0.6806, "strangler-fig": 0.3194 }
  },
  "shrubs": {
   "meant": "130 tree-fern 0.550, stilt-palm 0.150, psychotria 0.300",
   "density": 0.4412,
   "ratio": { "tree-fern": 0.3635, "stilt-palm": 0.6172, "psychotria": 0.01931 }
  },
  "accents": {
   "meant": "120 bromeliad 0.300, forest-begonia 0.150, anthurium 0.150, birds-nest-fern 0.250, jungle-fern 0.150",
   "density": 0.03521,
   "ratio": { "bromeliad": 0.2321, "forest-begonia": 0.002166, "anthurium": 0.04593, "birds-nest-fern": 0.1644, "jungle-fern": 0.5554 }
  }
 },
 "forest-rainforest-congo-oil-palm": {
  "canopy": {
   "meant": "35 kapok 0.100, rainforest-hardwood 0.600, oil-palm 0.300",
   "density": 1.006,
   "ratio": { "kapok": 0.227, "rainforest-hardwood": 0.6659, "oil-palm": 0.1071 }
  },
  "shrubs": {
   "meant": "200 elephant-ear 0.300, understory-fan-palm 0.250, dieffenbachia 0.250, psychotria 0.200",
   "density": 0.1065,
   "ratio": { "elephant-ear": 0.1884, "understory-fan-palm": 0.7042, "dieffenbachia": 0.03707, "psychotria": 0.07038 }
  },
  "accents": {
   "meant": "130 calathea 0.500, caladium 0.150, sword-fern 0.200, anthurium 0.150",
   "density": 0.0295,
   "ratio": { "calathea": 0.692, "caladium": 0.003212, "sword-fern": 0.1876, "anthurium": 0.1172 }
  }
 }
};
