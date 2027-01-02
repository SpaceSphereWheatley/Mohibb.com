/* Clothing vocabulary shared by the page and the API.
   Derived from Wardrowbe (github.com/Anyesh/wardrowbe):

   MIT License

   Copyright (c) 2026 Anish S.

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to deal
   in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is
   furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE.
*/

export const TYPES = [
  {"value": "shirt", "role": "base_top", "subtypes": ["henley", "button-down", "oxford", "flannel", "hawaiian", "camp-collar"]},
  {"value": "t-shirt", "role": "base_top"},
  {"value": "top", "role": "base_top"},
  {"value": "pants", "role": "bottom", "subtypes": ["chinos", "joggers", "cargo", "trousers", "sweatpants"]},
  {"value": "jeans", "role": "bottom"},
  {"value": "shorts", "role": "bottom"},
  {"value": "dress", "role": "full_body", "subtypes": ["sundress", "slip-dress", "maxi", "midi", "wrap", "shirt-dress", "a-line"]},
  {"value": "jumpsuit", "role": "full_body"},
  {"value": "skirt", "role": "bottom", "subtypes": ["mini", "midi", "maxi", "pleated", "wrap", "pencil"]},
  {"value": "jacket", "role": "outer_layer", "subtypes": ["denim-jacket", "bomber", "parka", "windbreaker", "trucker", "anorak", "puffer"]},
  {"value": "coat", "role": "outer_layer", "subtypes": ["puffer"]},
  {"value": "sweater", "role": "base_top", "subtypes": ["pullover", "crewneck", "turtleneck", "v-neck"]},
  {"value": "hoodie", "role": "mid_layer"},
  {"value": "blazer", "role": "outer_layer"},
  {"value": "suit", "role": "suit"},
  {"value": "vest", "role": "mid_layer", "subtypes": ["waistcoat", "sweater-vest", "puffer"]},
  {"value": "cardigan", "role": "mid_layer"},
  {"value": "polo", "role": "base_top"},
  {"value": "blouse", "role": "base_top"},
  {"value": "tank-top", "role": "base_top"},
  {"value": "shoes", "role": "footwear", "subtypes": ["loafers", "oxfords", "mules", "platforms"]},
  {"value": "sneakers", "role": "footwear", "subtypes": ["low-top", "high-top", "chunky", "slip-on"]},
  {"value": "boots", "role": "footwear", "subtypes": ["ankle", "chelsea", "combat", "knee-high", "rain"]},
  {"value": "sandals", "role": "footwear"},
  {"value": "socks", "role": "socks", "subtypes": ["ankle", "crew", "knee-high", "no-show", "dress", "athletic"]},
  {"value": "tights", "role": "legwear", "subtypes": ["sheer", "opaque", "patterned", "thermal"]},
  {"value": "tie", "role": "neckwear", "subtypes": ["necktie", "bow-tie", "bolo"]},
  {"value": "hat", "role": "accessory"},
  {"value": "scarf", "role": "accessory"},
  {"value": "belt", "role": "accessory"},
  {"value": "bag", "role": "accessory"},
  {"value": "accessories", "role": "accessory"},
  {"value": "leggings", "role": "bottom"},
  {"value": "camisole", "role": "base_top"},
  {"value": "bodysuit", "role": "base_top"},
  {"value": "sweatshirt", "role": "base_top"},
  {"value": "heels", "role": "footwear"},
  {"value": "flats", "role": "footwear"},
  {"value": "overalls", "role": "bottom"},
  {"value": "poncho", "role": "outer_layer"},
  {"value": "watch", "role": "accessory"},
];

export const COLORS = [
  {"value": "black", "hex": "#1a1a1a"},
  {"value": "white", "hex": "#FAFAFA"},
  {"value": "gray", "hex": "#808080"},
  {"value": "navy", "hex": "#1B2A4A"},
  {"value": "blue", "hex": "#4A7DB8"},
  {"value": "light-blue", "hex": "#9CBFE0"},
  {"value": "red", "hex": "#C44536"},
  {"value": "burgundy", "hex": "#722F37"},
  {"value": "pink", "hex": "#E8A0B0"},
  {"value": "green", "hex": "#4A7C59"},
  {"value": "olive", "hex": "#707B52"},
  {"value": "yellow", "hex": "#D4A84B"},
  {"value": "orange", "hex": "#D2691E"},
  {"value": "purple", "hex": "#6B5B7A"},
  {"value": "brown", "hex": "#8B5A3C"},
  {"value": "tan", "hex": "#C9B896"},
  {"value": "beige", "hex": "#D4C4A8"},
  {"value": "cream", "hex": "#F5F5DC"},
  {"value": "gold", "hex": "#B08D3C"},
  {"value": "silver", "hex": "#BFC1C2"},
];

export const PATTERNS = ["solid", "striped", "plaid", "checkered", "floral", "graphic", "geometric", "polka-dot", "camouflage", "animal-print"];

export const MATERIALS = ["cotton", "denim", "leather", "wool", "polyester", "silk", "linen", "knit", "fleece", "suede", "velvet", "nylon", "canvas", "down", "shearling", "poplin", "chambray", "satin", "viscose", "tropical-wool", "jersey", "pique", "twill", "wool-blend", "corduroy", "flannel", "tweed", "cashmere", "mohair", "faux-leather", "technical"];

export const WEIGHTS = ["light", "medium", "heavy"];

export const SLEEVES = ["sleeveless", "short", "long"];

export const FORMALITY = ["very-casual", "casual", "smart-casual", "business-casual", "formal", "very-formal"];

export const STYLES = ["casual", "classic", "sporty", "minimalist", "bohemian", "preppy", "streetwear", "elegant", "athletic", "vintage", "modern", "rugged"];

export const SEASONS = ["spring", "summer", "fall", "winter", "all-season"];

export const FITS = ["slim", "regular", "relaxed", "oversized", "tailored", "cropped"];
